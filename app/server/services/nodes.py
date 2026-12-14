"""Node types of the services the user subscribes to. Loaded at startup by WorkflowsConfig.ready."""

from workflows.registry import NodeType, register

from . import github, google


def _check_number(parameters):
    number = parameters.get("number")
    if number is not None and not number.isdigit():
        return ["number must be an issue number, like 12 or {{ trigger.number }}."]
    return []


def _check_issue_target(parameters):
    errors = github.check_repository(parameters["repository"]) if "repository" in parameters else []
    return errors + _check_number(parameters)


@register
class GitHubIssueOpened(NodeType):
    service = "github"
    action = "issue_opened"
    kind = "trigger"
    description = "Starts the workflow when an issue is opened on a repository."
    parameters = {"repository": "Repository to watch, as owner/name"}
    publishes = {
        "repository": "Repository of the issue, as owner/name",
        "number": "Number of the issue",
        "title": "Title of the issue",
        "url": "Web address of the issue",
        "author": "Login of the person who opened it",
        "labels": "Label names separated by commas, without spaces around them (empty when none)",
    }
    needs_subscription = True
    # Issues read per check: more new issues than this between two checks are not all seen
    PAGE_SIZE = 30

    def check(self, parameters):
        return github.check_repository(parameters.get("repository", ""))

    def poll(self, parameters, state, user):
        repository = parameters["repository"]
        issues = github.request(
            user, "GET", f"/repos/{repository}/issues",
            params={"state": "all", "sort": "created", "direction": "desc", "per_page": self.PAGE_SIZE},
        )
        # The issues endpoint also lists pull requests
        issues = [issue for issue in issues if "pull_request" not in issue]
        last = state.get("last_number") if state.get("repository") == repository else None
        newest = max((issue["number"] for issue in issues), default=last or 0)
        if last is None:
            # First check: remember where the repository stands, start nothing
            return [], {"repository": repository, "last_number": newest}
        new_issues = sorted((issue for issue in issues if issue["number"] > last), key=lambda issue: issue["number"])
        events = [
            {
                "id": str(issue["id"]),
                "data": {
                    "repository": repository,
                    "number": str(issue["number"]),
                    "title": issue["title"],
                    "url": issue["html_url"],
                    "author": (issue.get("user") or {}).get("login", ""),
                    "labels": ",".join(label["name"] for label in issue.get("labels", [])),
                },
            }
            for issue in new_issues
        ]
        return events, {"repository": repository, "last_number": max(newest, last)}


@register
class GitHubCommentIssue(NodeType):
    service = "github"
    action = "comment_issue"
    kind = "reaction"
    description = "Posts a comment on an issue."
    parameters = {
        "repository": "Repository, as owner/name, usually {{ trigger.repository }}",
        "number": "Number of the issue, usually {{ trigger.number }}",
        "body": "Text of the comment (Markdown)",
    }
    publishes = {"comment_id": "Id of the comment", "comment_url": "Web address of the comment"}
    needs_subscription = True

    def check(self, parameters):
        return _check_issue_target(parameters)

    def run(self, parameters, user):
        comment = github.request(
            user, "POST", f"/repos/{parameters['repository']}/issues/{parameters['number']}/comments",
            json={"body": parameters["body"]},
        )
        return {"comment_id": str(comment["id"]), "comment_url": comment["html_url"]}


@register
class GitHubAddLabel(NodeType):
    service = "github"
    action = "add_label"
    kind = "reaction"
    description = "Adds a label to an issue. GitHub creates the label if the repository does not have it."
    parameters = {
        "repository": "Repository, as owner/name, usually {{ trigger.repository }}",
        "number": "Number of the issue, usually {{ trigger.number }}",
        "label": "Name of the label",
    }
    publishes = {"labels": "Label names of the issue afterwards, separated by commas"}
    needs_subscription = True

    def check(self, parameters):
        errors = _check_issue_target(parameters)
        if "label" in parameters and not parameters["label"].strip():
            errors.append("label cannot be empty.")
        return errors

    def run(self, parameters, user):
        labels = github.request(
            user, "POST", f"/repos/{parameters['repository']}/issues/{parameters['number']}/labels",
            json={"labels": [parameters["label"].strip()]},
        )
        return {"labels": ",".join(label["name"] for label in labels)}


@register
class GoogleSendEmail(NodeType):
    service = "google"
    action = "send_email"
    kind = "reaction"
    description = "Sends an email from your Gmail account."
    parameters = {
        "to": "Address of the recipient, one email address",
        "subject": "Subject of the email",
        "body": "Text of the email",
    }
    publishes = {"message_id": "Id of the sent message in Gmail"}
    needs_subscription = True

    def check(self, parameters):
        return google.check_address(parameters["to"]) if "to" in parameters else []

    def run(self, parameters, user):
        return {"message_id": google.send_email(user, parameters["to"], parameters["subject"], parameters["body"])}
