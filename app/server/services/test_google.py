"""Gmail node: the email sent, its checks, and the bug mail workflow end to end."""

import base64
import email
from email.policy import default
from unittest import mock

from workflows.models import Execution, Workflow
from workflows.registry import get_node_type
from workflows.tasks import poll_workflow

from .google import GoogleError
from .models import ServiceSubscription
from .test_nodes import REPOSITORY, GitHubNodeTestCase, answer, issue

OWNER = "owner@example.com"


def decode(raw):
    return email.message_from_bytes(base64.urlsafe_b64decode(raw), policy=default)


class FakeServices:
    """Stands for GitHub and Gmail: GitHub lists `issues`, every write is recorded."""

    def __init__(self, github):
        self.github = github
        self.mails = []

    def __call__(self, method, url, headers, timeout, **kwargs):
        if url.startswith("https://gmail.googleapis.com/"):
            assert headers["Authorization"] == "Bearer ya29.secret"
            self.mails.append(decode(kwargs["json"]["raw"]))
            return answer({"id": f"msg-{len(self.mails)}"})
        return self.github(method, url, headers, timeout, **kwargs)


class GmailTestCase(GitHubNodeTestCase):
    def setUp(self):
        super().setUp()
        ServiceSubscription.objects.create(user=self.user, service="google", access_token="ya29.secret")
        self.services = FakeServices(self.github)
        patcher = mock.patch("services.http.requests.request", side_effect=self.services)
        patcher.start()
        self.addCleanup(patcher.stop)


class SendEmailTests(GmailTestCase):
    def send(self, **parameters):
        values = {"to": OWNER, "subject": "New bug", "body": "Line 1\nLine 2", **parameters}
        return get_node_type("google", "send_email").run(values, self.user)

    def test_sends_a_plain_text_email(self):
        self.assertEqual(self.send(body="Hello\nBye"), {"message_id": "msg-1"})
        mail = self.services.mails[0]
        self.assertEqual(mail["To"], OWNER)
        self.assertEqual(mail["Subject"], "New bug")
        self.assertEqual(mail.get_content().strip().splitlines(), ["Hello", "Bye"])

    def test_a_line_break_in_the_subject_cannot_add_a_header(self):
        self.send(subject="Bug\r\nBcc: spy@example.com")
        mail = self.services.mails[0]
        self.assertIsNone(mail["Bcc"])
        self.assertEqual(mail["Subject"], "Bug Bcc: spy@example.com")

    def test_one_address_only(self):
        node = get_node_type("google", "send_email")
        self.assertEqual(node.check({"to": OWNER}), [])
        for bad in ("not an address", "a@x.com, b@x.com", "Spy <spy@x.com>"):
            self.assertEqual(len(node.check({"to": bad})), 1, bad)
        # A reference gets its value at run time: checked again before sending
        with self.assertRaises(GoogleError):
            self.send(to="a@x.com\nBcc: spy@x.com")
        self.assertEqual(self.services.mails, [])

    def test_gmail_error_message_without_the_token(self):
        refused = answer({"error": {"message": "Insufficient Permission"}}, 403)
        with mock.patch("services.http.requests.request", return_value=refused), self.assertRaises(GoogleError) as raised:
            self.send()
        self.assertIn("Gmail answered 403", str(raised.exception))
        self.assertIn("Insufficient Permission", str(raised.exception))
        self.assertNotIn("ya29.secret", str(raised.exception))

    def test_needs_a_google_subscription(self):
        ServiceSubscription.objects.filter(service="google").delete()
        with self.assertRaisesMessage(Exception, "Subscribe to google"):
            self.send()


def bug_mail_workflow():
    """New issue labelled bug -> mail to the owner of the repository. Any other issue -> nothing."""
    return {
        "name": "Bug mail",
        "enabled": True,
        "nodes": [
            {"name": "trigger", "service": "github", "action": "issue_opened", "parameters": {"repository": REPOSITORY}},
            {
                "name": "is_bug", "service": "condition", "action": "compare",
                "parameters": {"value": ",{{ trigger.labels }},", "operator": "contains", "expected": ",bug,"},
            },
            {
                "name": "mail_owner", "service": "google", "action": "send_email",
                "parameters": {
                    "to": OWNER,
                    "subject": "New bug on {{ trigger.repository }}: {{ trigger.title }}",
                    "body": "{{ trigger.author }} opened {{ trigger.url }}",
                },
            },
        ],
        "edges": [
            {"source": "trigger", "target": "is_bug"},
            {"source": "is_bug", "target": "mail_owner", "branch": "true"},
        ],
    }


class BugMailTests(GmailTestCase):
    def test_end_to_end(self):
        response = self.client.post("/api/workflows", bug_mail_workflow(), format="json")
        self.assertEqual(response.status_code, 201, response.data)
        workflow = Workflow.objects.get(pk=response.data["id"])

        self.github.issues = [issue(1)]
        poll_workflow(workflow.pk)
        self.github.issues = [issue(3, "Login fails", ["bug"]), issue(2, "Add dark mode", ["debug"]), issue(1)]
        self.assertEqual(poll_workflow(workflow.pk), 2)

        # One mail, for the bug only, and nothing written on GitHub
        self.assertEqual(len(self.services.mails), 1)
        mail = self.services.mails[0]
        self.assertEqual(mail["To"], OWNER)
        self.assertEqual(mail["Subject"], f"New bug on {REPOSITORY}: Login fails")
        self.assertIn(f"bob opened https://github.com/{REPOSITORY}/issues/3", mail.get_content())
        self.assertEqual(self.github.writes, [])

        other, bug = Execution.objects.order_by("pk")
        self.assertEqual([step.node_name for step in other.steps.all()], ["trigger", "is_bug"])
        self.assertEqual(other.status, Execution.Status.SUCCEEDED)
        self.assertEqual([step.node_name for step in bug.steps.all()], ["trigger", "is_bug", "mail_owner"])
        self.assertEqual(bug.steps.get(node_name="mail_owner").outputs, {"message_id": "msg-1"})

        # Same issues on the next check: no second mail
        self.assertEqual(poll_workflow(workflow.pk), 0)
        self.assertEqual(len(self.services.mails), 1)
