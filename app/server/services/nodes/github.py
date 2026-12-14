"""GitHub: the issues of the user's repositories, through the scope "repo" of the subscription."""

import re

from workflows.registry import NodeType, register

from ..api import call

API = "https://api.github.com"
# owner/name, never "." or "..": a value coming from a reference must not reach another API path
REPOSITORY = re.compile(r"[A-Za-z0-9-]+/(?!\.\.?$)[A-Za-z0-9_.-]+")
NUMBER = re.compile(r"[0-9]+")
# shortcut: one page per check, so more than 30 new issues between two checks lose the oldest; page through if a repository needs it
PAGE_SIZE = 30


def _errors(parameters):
    errors = []
    if "repository" in parameters and not REPOSITORY.fullmatch(parameters["repository"]):
        errors.append("repository must be written owner/name.")
    if "issue" in parameters and not NUMBER.fullmatch(parameters["issue"]):
        errors.append("issue must be the number of an issue.")
    return errors


def _issue_url(parameters):
    # Checked again at run time: a reference only gets its value now
    errors = _errors(parameters)
    if errors:
        raise ValueError(" ".join(errors))
    return f"{API}/repos/{parameters['repository']}/issues/{parameters['issue']}"


class GitHubNode(NodeType):
    service = "github"
    needs_subscription = True

    def check(self, parameters):
        return _errors(parameters)


@register
class IssueOpened(GitHubNode):
    action = "issue_opened"
    kind = "trigger"
    description = "An issue is opened in one of your repositories."
    parameters = {"repository": "Repository, written owner/name"}
    publishes = {
        "number": "Number of the issue",
        "title": "Title of the issue",
        "body": "Text of the issue",
        "author": "Login of the author",
        "url": "Address of the issue",
    }

    def poll(self, parameters, state, user):
        errors = _errors(parameters)
        if errors:
            raise ValueError(" ".join(errors))
        issues = call(
            user, "github", "GET", f"{API}/repos/{parameters['repository']}/issues",
            params={"state": "all", "sort": "created", "direction": "desc", "per_page": PAGE_SIZE},
        )
        # GitHub lists pull requests with the issues
        issues = [issue for issue in issues if "pull_request" not in issue]
        newest = max((issue["number"] for issue in issues), default=0)
        if "last" not in state:
            # First check: the issues already there are not new
            return [], {"last": newest}
        events = [
            {
                "id": str(issue["id"]),
                "data": {
                    "number": issue["number"],
                    "title": issue["title"],
                    "body": issue["body"],
                    "author": issue["user"]["login"],
                    "url": issue["html_url"],
                },
            }
            for issue in reversed(issues)
            if issue["number"] > state["last"]
        ]
        return events, {"last": max(newest, state["last"])}


@register
class CommentIssue(GitHubNode):
    action = "comment_issue"
    kind = "reaction"
    description = "Adds a comment to an issue."
    parameters = {
        "repository": "Repository, written owner/name",
        "issue": "Number of the issue",
        "text": "Text of the comment",
    }
    publishes = {"url": "Address of the comment"}

    def run(self, parameters, user):
        comment = call(user, "github", "POST", f"{_issue_url(parameters)}/comments", json={"body": parameters["text"]})
        return {"url": comment["html_url"]}


@register
class AddLabel(GitHubNode):
    action = "add_label"
    kind = "reaction"
    description = "Adds a label to an issue."
    parameters = {
        "repository": "Repository, written owner/name",
        "issue": "Number of the issue",
        "label": "Name of the label",
    }
    publishes = {"labels": "Labels of the issue after the change, separated by commas"}

    def run(self, parameters, user):
        labels = call(user, "github", "POST", f"{_issue_url(parameters)}/labels", json={"labels": [parameters["label"]]})
        return {"labels": ", ".join(label["name"] for label in labels)}
