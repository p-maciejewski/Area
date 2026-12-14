# How to extend AREA

How to add a Service, an Action, a REAction or a workflow node. For the setup and the Git rules, read [CONTRIBUTING.md](CONTRIBUTING.md).

## The idea

- A **Service** is a product the user connects, such as GitHub.
- An **Action** detects an event: an issue is opened. In a workflow, it is the trigger.
- A **REAction** performs a task: comment on the issue.

Actions, REActions and the built-in nodes (timer, condition) are all **node types**, registered at startup in `app/server/workflows/registry.py`. The engine, `about.json`, `/api/node-types` and the clients read that registry: adding a node type changes none of them.

Each service has its own file: `app/server/services/nodes/<service>.py`, such as `services/nodes/github.py`.

## Add an Action

```python
from workflows.registry import register

from ..api import call


@register
class IssueOpened(GitHubNode):  # GitHubNode sets service = "github" and needs_subscription = True
    action = "issue_opened"
    kind = "trigger"
    description = "An issue is opened in one of your repositories."
    parameters = {"repository": "Repository, written owner/name"}
    publishes = {"number": "Number of the issue", "title": "Title of the issue"}

    def poll(self, parameters, state, user):
        issues = call(user, "github", "GET", f"{API}/repos/{parameters['repository']}/issues")
        newest = max((issue["number"] for issue in issues), default=0)
        if "last" not in state:
            return [], {"last": newest}  # first check: what already exists is not new
        events = [
            {"id": str(issue["id"]), "data": {"number": issue["number"], "title": issue["title"]}}
            for issue in reversed(issues)
            if issue["number"] > state["last"]
        ]
        return events, {"last": max(newest, state["last"])}
```

- `parameters`: name and description of each value the user fills in. Every value is a text and may hold references such as `{{ trigger.title }}`.
- `publishes`: the keys the next nodes can use. A reference to a key that is not declared is refused when the workflow is saved.
- The hooks call `poll` with the state it returned the last time (`{}` the first time) and the owner of the workflow. Return the new events, oldest first.
- The event `id` must come from the service and never change: the engine runs a workflow once per id.

## Add a REAction

```python
@register
class CommentIssue(GitHubNode):
    action = "comment_issue"
    kind = "reaction"
    description = "Adds a comment to an issue."
    parameters = {"repository": "Repository, written owner/name", "issue": "Number of the issue", "text": "Text"}
    publishes = {"url": "Address of the comment"}

    def check(self, parameters):
        # Values known when the workflow is saved; a value holding a reference is not here
        return [] if NUMBER.fullmatch(parameters.get("issue", "0")) else ["issue must be the number of an issue."]

    def run(self, parameters, user):
        comment = call(user, "github", "POST", f"{_issue_url(parameters)}/comments", json={"body": parameters["text"]})
        return {"url": comment["html_url"]}
```

- `run` receives the parameters with every reference replaced by its text.
- Check again in `run` each value that goes into an address or a header: a reference can bring any text (see `_issue_url` in `github.py`).
- Do not hide errors: raise an exception with a message for the user. The engine stops the workflow and shows the message in its history. `call` already turns a refusal of the service into a `ServiceError`.

## Add a Service

1. For OAuth2, add it to `SERVICES` in `services/oauth.py` with the smallest scopes possible, and its client to the configuration (server README, "Service subscriptions").
2. Create `services/nodes/<service>.py` with its Actions and REActions, at least one of each, and import it in `services/nodes/__init__.py`.
3. Write `services/test_<service>.py`: a success and an error for each node type, with `requests` mocked, as in `services/test_github.py`.

Never rename a `service` or an `action` after it is merged: the users' workflows depend on it.

## Add a workflow node

There are three kinds of node: trigger, condition and reaction. A new kind changes the engine, so discuss it with the team and write the decision in `docs/adr/` first. Then update:

1. `Node.Kind` in `workflows/models.py` and its migration;
2. the checks when a workflow is saved, in `workflows/validation.py`;
3. the engine, `workflows/engine.py`;
4. the web builder and the mobile display;
5. the tests.

Values such as `{{ trigger.title }}` are only replaced by text. Never run code written by a user.

## Before the pull request

- [ ] It answers a real need, explained in the pull request.
- [ ] Every published value is declared in `publishes`.
- [ ] The tests cover a success and an error, with `requests` mocked.
- [ ] There is no secret in the code or the logs.
- [ ] It was tried once with a real account (server README, "Run a workflow by hand").