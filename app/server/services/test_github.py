"""GitHub node types, and the MVP workflow they make possible. GitHub is never called: requests is mocked."""

from unittest import mock

import requests
from rest_framework.test import APITestCase

from accounts.models import User
from workflows.engine import execute
from workflows.models import Execution, Workflow

from .api import ServiceError
from .models import ServiceSubscription
from .nodes.github import AddLabel, CommentIssue, IssueOpened

REQUEST = "services.api.requests.request"


def answer(data, status=200):
    return mock.Mock(ok=status < 400, status_code=status, json=mock.Mock(return_value=data))


def issue(number, title="Crash on save", pull=False):
    data = {
        "id": 1000 + number,
        "number": number,
        "title": title,
        "body": None,
        "user": {"login": "ana"},
        "html_url": f"https://github.com/o/r/issues/{number}",
    }
    return {**data, "pull_request": {}} if pull else data


class GitHubNodeTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(email="a@x.com", username="a", password="x")
        ServiceSubscription.objects.create(user=self.user, service="github", access_token="token")

    def test_first_check_only_remembers_the_newest_issue(self):
        with mock.patch(REQUEST, return_value=answer([issue(3), issue(2)])) as request:
            events, state = IssueOpened().poll({"repository": "o/r"}, {}, self.user)
        self.assertEqual((events, state), ([], {"last": 3}))
        method, url = request.call_args.args
        self.assertEqual((method, url), ("GET", "https://api.github.com/repos/o/r/issues"))
        self.assertEqual(request.call_args.kwargs["headers"]["Authorization"], "Bearer token")

    def test_new_issues_become_events_oldest_first_without_pull_requests(self):
        listed = [issue(6, pull=True), issue(5), issue(4), issue(3)]
        with mock.patch(REQUEST, return_value=answer(listed)):
            events, state = IssueOpened().poll({"repository": "o/r"}, {"last": 3}, self.user)
        self.assertEqual([event["id"] for event in events], ["1004", "1005"])
        self.assertEqual(events[0]["data"], {
            "number": 4, "title": "Crash on save", "body": None, "author": "ana",
            "url": "https://github.com/o/r/issues/4",
        })
        self.assertEqual(state, {"last": 5})

    def test_comment_and_label(self):
        parameters = {"repository": "o/r", "issue": "7"}
        with mock.patch(REQUEST, return_value=answer({"html_url": "https://github.com/c/1"})) as request:
            self.assertEqual(CommentIssue().run({**parameters, "text": "Thanks"}, self.user), {"url": "https://github.com/c/1"})
        self.assertEqual(request.call_args.args, ("POST", "https://api.github.com/repos/o/r/issues/7/comments"))
        self.assertEqual(request.call_args.kwargs["json"], {"body": "Thanks"})
        with mock.patch(REQUEST, return_value=answer([{"name": "bug"}, {"name": "triage"}])) as request:
            self.assertEqual(AddLabel().run({**parameters, "label": "bug"}, self.user), {"labels": "bug, triage"})
        self.assertEqual(request.call_args.kwargs["json"], {"labels": ["bug"]})

    def test_a_value_from_a_reference_cannot_reach_another_api_path(self):
        for repository, number in [("../..", "1"), ("o/..", "1"), ("o/r", "1/../../../user"), ("o/r", "²")]:
            with self.subTest(repository=repository, number=number), mock.patch(REQUEST) as request:
                with self.assertRaises(ValueError):
                    CommentIssue().run({"repository": repository, "issue": number, "text": "x"}, self.user)
                request.assert_not_called()
        self.assertEqual(
            CommentIssue().check({"repository": "o", "issue": "x"}),
            ["repository must be written owner/name.", "issue must be the number of an issue."],
        )
        self.assertEqual(CommentIssue().check({"repository": "my-org/my.repo", "issue": "12"}), [])

    def test_failures_have_a_message_for_the_user(self):
        parameters = {"repository": "o/r", "issue": "7", "text": "x"}
        cases = [
            (answer({"message": "Not Found"}, status=404), "github answered 404."),
            (requests.ConnectionError("down"), "github could not be reached."),
        ]
        for outcome, message in cases:
            with (
                self.subTest(message=message),
                mock.patch(REQUEST, side_effect=[outcome]),
                self.assertRaisesMessage(ServiceError, message),
            ):
                CommentIssue().run(parameters, self.user)
        ServiceSubscription.objects.all().delete()
        with self.assertRaisesMessage(ServiceError, "Subscribe to github first."):
            CommentIssue().run(parameters, self.user)


def triage_workflow():
    """MVP demonstration: an issue is opened, a bug gets a label and an answer, anything else an answer."""

    def node(name, action, **parameters):
        return {"name": name, "service": "github", "action": action, "parameters": {"repository": "o/r", **parameters}}

    return {
        "name": "Triage new issues",
        "nodes": [
            node("trigger", "issue_opened"),
            {"name": "is_bug", "service": "condition", "action": "compare",
             "parameters": {"value": "{{ trigger.title }}", "operator": "contains", "expected": "bug"}},
            node("label", "add_label", issue="{{ trigger.number }}", label="bug"),
            node("answer_bug", "comment_issue", issue="{{ trigger.number }}",
                 text="Thanks @{{ trigger.author }}, the bug is now labelled ({{ label.labels }})."),
            node("answer_other", "comment_issue", issue="{{ trigger.number }}", text="Thanks, we will read it soon."),
        ],
        "edges": [
            {"source": "trigger", "target": "is_bug"},
            {"source": "is_bug", "target": "label", "branch": "true"},
            {"source": "label", "target": "answer_bug"},
            {"source": "is_bug", "target": "answer_other", "branch": "false"},
        ],
    }


class TriageWorkflowTests(APITestCase):
    def test_the_mvp_workflow_is_valid_and_runs_both_reactions(self):
        user = User.objects.create_user(email="a@x.com", username="a", password="x")
        ServiceSubscription.objects.create(user=user, service="github", access_token="token")
        self.client.force_authenticate(user)
        response = self.client.post("/api/workflows", triage_workflow(), format="json")
        self.assertEqual(response.status_code, 201, response.data)

        event = {"number": 9, "title": "Bug: crash on save", "body": "", "author": "ana", "url": "u"}
        github = [answer([{"name": "bug"}]), answer({"html_url": "https://github.com/c/2"})]
        with mock.patch(REQUEST, side_effect=github) as request:
            execution = execute(Workflow.objects.get(pk=response.data["id"]), event)

        self.assertEqual(execution.status, Execution.Status.SUCCEEDED)
        self.assertEqual([step.node_name for step in execution.steps.all()], ["trigger", "is_bug", "label", "answer_bug"])
        comment = request.call_args_list[1]
        self.assertEqual(comment.args[1], "https://api.github.com/repos/o/r/issues/9/comments")
        self.assertEqual(comment.kwargs["json"], {"body": "Thanks @ana, the bug is now labelled (bug)."})
