"""GitHub nodes: first check, new issues, reactions, errors, and the bug triage workflow end to end."""

from unittest import mock

import requests
from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from workflows.models import Execution, Workflow
from workflows.registry import get_node_type
from workflows.tasks import poll_workflow

from .github import GitHubError
from .models import ServiceSubscription

User = get_user_model()

REPOSITORY = "acme/app"


def issue(number, title="Crash", labels=(), pull_request=False):
    data = {
        "id": 1000 + number,
        "number": number,
        "title": title,
        "html_url": f"https://github.com/{REPOSITORY}/issues/{number}",
        "user": {"login": "bob"},
        "labels": [{"name": name} for name in labels],
    }
    if pull_request:
        data["pull_request"] = {}
    return data


def answer(payload, status=200):
    response = mock.Mock(ok=status < 400, status_code=status, content=b"x")
    response.json.return_value = payload
    return response


class FakeGitHub:
    """Stands for api.github.com: lists `issues`, records every write."""

    def __init__(self):
        self.issues = []
        self.writes = []

    def __call__(self, method, url, headers, timeout, **kwargs):
        assert headers["Authorization"] == "Bearer gho_secret"
        path = url.removeprefix("https://api.github.com")
        if method == "GET":
            return answer(self.issues)
        self.writes.append((method, path, kwargs["json"]))
        if path.endswith("/comments"):
            return answer({"id": 7, "html_url": "https://github.com/c/7"}, 201)
        return answer([{"name": name} for name in kwargs["json"]["labels"]])


class GitHubNodeTestCase(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(email="a@x.com", username="a", password="x")
        self.client.force_authenticate(self.user)
        ServiceSubscription.objects.create(user=self.user, service="github", access_token="gho_secret")
        self.github = FakeGitHub()
        patcher = mock.patch("services.http.requests.request", side_effect=self.github)
        patcher.start()
        self.addCleanup(patcher.stop)


class GitHubNodeTests(GitHubNodeTestCase):
    def poll(self, state):
        return get_node_type("github", "issue_opened").poll({"repository": REPOSITORY}, state, self.user)

    def test_first_check_starts_nothing(self):
        self.github.issues = [issue(3), issue(2)]
        self.assertEqual(self.poll({}), ([], {"repository": REPOSITORY, "last_number": 3}))

    def test_new_issues_become_events_oldest_first(self):
        self.github.issues = [issue(6, "Six", ["bug", "ui"]), issue(5, pull_request=True), issue(4, "Four"), issue(3)]
        events, state = self.poll({"repository": REPOSITORY, "last_number": 3})
        self.assertEqual([event["data"]["number"] for event in events], ["4", "6"])
        self.assertEqual(events[1]["id"], "1006")
        self.assertEqual(events[1]["data"]["labels"], "bug,ui")
        self.assertEqual(events[1]["data"]["author"], "bob")
        self.assertEqual(state["last_number"], 6)

    def test_another_repository_starts_from_scratch(self):
        self.github.issues = [issue(9)]
        events, state = self.poll({"repository": "acme/other", "last_number": 3})
        self.assertEqual(events, [])
        self.assertEqual(state, {"repository": REPOSITORY, "last_number": 9})

    def test_comment(self):
        node = get_node_type("github", "comment_issue")
        outputs = node.run({"repository": REPOSITORY, "number": "4", "body": "Thanks"}, self.user)
        self.assertEqual(outputs, {"comment_id": "7", "comment_url": "https://github.com/c/7"})
        self.assertEqual(self.github.writes, [("POST", f"/repos/{REPOSITORY}/issues/4/comments", {"body": "Thanks"})])

    def test_error_message_names_the_answer_not_the_token(self):
        not_found = answer({"message": "Not Found"}, 404)
        add_label = get_node_type("github", "add_label")
        with (
            mock.patch("services.http.requests.request", return_value=not_found),
            self.assertRaises(GitHubError) as raised,
        ):
            add_label.run({"repository": REPOSITORY, "number": "4", "label": "x"}, self.user)
        self.assertIn("404", str(raised.exception))
        self.assertIn("Not Found", str(raised.exception))
        self.assertNotIn("gho_secret", str(raised.exception))

    def test_unreachable_github(self):
        with (
            mock.patch("services.http.requests.request", side_effect=requests.Timeout("gho_secret")),
            self.assertRaisesMessage(GitHubError, "could not be reached (Timeout)"),
        ):
            self.poll({})

    def test_needs_a_subscription(self):
        ServiceSubscription.objects.all().delete()
        with self.assertRaisesMessage(Exception, "Subscribe to github"):
            self.poll({})

    def test_parameters_checked_at_save(self):
        node = get_node_type("github", "comment_issue")
        self.assertEqual(node.check({"repository": "acme/app", "number": "12"}), [])
        self.assertEqual(len(node.check({"repository": "not a repo", "number": "twelve"})), 2)


def triage_workflow():
    """New issue: labelled bug -> label + comment, otherwise -> triage label."""
    target = {"repository": "{{ trigger.repository }}", "number": "{{ trigger.number }}"}
    return {
        "name": "Bug triage",
        "enabled": True,
        "nodes": [
            {"name": "trigger", "service": "github", "action": "issue_opened", "parameters": {"repository": REPOSITORY}},
            {
                "name": "is_bug", "service": "condition", "action": "compare",
                "parameters": {"value": ",{{ trigger.labels }},", "operator": "contains", "expected": ",bug,"},
            },
            {"name": "confirm", "service": "github", "action": "add_label", "parameters": {**target, "label": "bug-confirmed"}},
            {
                "name": "thank_author", "service": "github", "action": "comment_issue",
                "parameters": {**target, "body": "Thanks {{ trigger.author }}, we are looking at it."},
            },
            {"name": "add_triage", "service": "github", "action": "add_label", "parameters": {**target, "label": "triage"}},
        ],
        "edges": [
            {"source": "trigger", "target": "is_bug"},
            {"source": "is_bug", "target": "confirm", "branch": "true"},
            {"source": "confirm", "target": "thank_author"},
            {"source": "is_bug", "target": "add_triage", "branch": "false"},
        ],
    }


class BugTriageTests(GitHubNodeTestCase):
    def test_end_to_end(self):
        response = self.client.post("/api/workflows", triage_workflow(), format="json")
        self.assertEqual(response.status_code, 201, response.data)
        workflow = Workflow.objects.get(pk=response.data["id"])

        self.github.issues = [issue(1)]
        poll_workflow(workflow.pk)
        self.assertFalse(Execution.objects.exists())

        self.github.issues = [issue(3, "Login fails", ["bug"]), issue(2, "Add dark mode", ["debug"]), issue(1)]
        self.assertEqual(poll_workflow(workflow.pk), 2)
        self.assertEqual(self.github.writes, [
            ("POST", f"/repos/{REPOSITORY}/issues/2/labels", {"labels": ["triage"]}),
            ("POST", f"/repos/{REPOSITORY}/issues/3/labels", {"labels": ["bug-confirmed"]}),
            ("POST", f"/repos/{REPOSITORY}/issues/3/comments", {"body": "Thanks bob, we are looking at it."}),
        ])
        bug = Execution.objects.order_by("pk").last()
        self.assertEqual(bug.status, Execution.Status.SUCCEEDED)
        self.assertEqual([step.node_name for step in bug.steps.all()], ["trigger", "is_bug", "confirm", "thank_author"])

        # Same issues on the next check: nothing runs again
        self.assertEqual(poll_workflow(workflow.pk), 0)
        self.assertEqual(len(self.github.writes), 3)
