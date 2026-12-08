# How to extend AREA

How to add a Service, an Action, a REAction or a workflow node. For the setup and the Git rules, read [CONTRIBUTING.md](.github/CONTRIBUTING.md).

> **Proposal.** The workflow engine does not exist yet. The files and classes below must be confirmed when it is written.

## The idea

- A **Service** is a product the user connects, such as GitHub.
- An **Action** detects an event: an issue is opened.
- A **REAction** performs a task: comment on the issue.

Each service is one file in `app/server/connectors/`. Adding one must not change the engine or the clients: they read the list of services from the server.

## Add an Action

```python
class IssueOpened(Action):
    id = "issue_opened"
    name = "Issue opened"
    description = "An issue is opened in a repository"
    params = {"repo": "Repository, as owner/name"}
    outputs = {"number": "Issue number", "title": "Issue title"}

    def detect(self, client, params):
        response = client.get(f"/repos/{params['repo']}/issues")
        response.raise_for_status()
        return [
            Event(id=str(issue["id"]), values={"number": issue["number"], "title": issue["title"]})
            for issue in response.json()
            # GitHub also returns pull requests in this list
            if "pull_request" not in issue
        ]
```

- `client` is already authenticated for the user.
- `outputs` lists the values that the next nodes can use, such as `{{ trigger.title }}`.
- The event `id` must come from the service and never change. Otherwise, the same event runs the workflow twice.

## Add a REAction

```python
class CommentIssue(Reaction):
    id = "comment_issue"
    name = "Comment on an issue"
    description = "Add a comment to an issue"
    params = {"repo": "Repository, as owner/name", "number": "Issue number", "body": "Text"}
    outputs = {"url": "Address of the comment"}

    def execute(self, client, params):
        path = f"/repos/{params['repo']}/issues/{params['number']}/comments"
        response = client.post(path, json={"body": params["body"]})
        response.raise_for_status()
        return {"url": response.json()["html_url"]}
```

Do not hide errors: the engine decides what to do when a REAction fails.

## Add a Service

1. Create `app/server/connectors/<service>.py` with its Actions and REActions (at least two in total).
2. Declare the service at the end of the file:

   ```python
   github = Service(
       id="github",
       name="GitHub",
       description="Issues of your repositories",
       actions=[IssueOpened()],
       reactions=[CommentIssue()],
   )
   ```

3. Add it to the list in `connectors/registry.py`.
4. For OAuth2, ask for the smallest permissions possible. Add the client id and secret to `.env.example` and `docker-compose.yml`.

Never rename an `id` after it is merged: the users' workflows depend on it.

## Add a workflow node

There are three kinds of node: trigger, condition and reaction. A new kind changes the engine, so discuss it with the team and write the decision in `docs/adr/` first. Then update:

1. the data model and its migration;
2. the validation when a workflow is saved;
3. the engine;
4. the web builder and the mobile display;
5. the tests.

Values such as `{{ trigger.title }}` are only replaced by text. Never run code written by a user.

## Before the pull request

- [ ] It answers a real need, explained in the pull request.
- [ ] Every returned value is declared in `outputs`.
- [ ] The tests cover a success and an error, with a fake `client`.
- [ ] There is no secret in the code or the logs.
- [ ] It was tried once with a real account.