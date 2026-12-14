# MVP demo: bug mail workflow

When an issue labelled `bug` is opened on the GitHub repository, the owner of the repository gets an email from the user's Gmail account. Any other issue runs the workflow up to the condition, then stops: the false branch is empty.

```
trigger (github.issue_opened) -> is_bug (condition.compare) -true-> mail_owner (google.send_email)
```

## How it works

- **Hook**: Celery Beat sends `workflows.tasks.poll_all` every `HOOK_POLL_SECONDS`. The worker checks the trigger of every enabled workflow (`workflows/tasks.py`).
- **First check**: the trigger only records the newest issue number. Issues opened before the workflow was created or enabled never start it.
- **Deduplication**: an issue starts the workflow once, even if it is seen again (`ProcessedEvent`).
- **Condition**: `,{{ trigger.labels }},` contains `,bug,`. The commas stop a `debug` label from matching.
- **Empty branch**: a condition needs a node on at least one branch. An empty branch ends the execution as a success (`workflows/validation.py`).
- **Tokens**: nodes use the user's subscriptions (`github`, `google`), refreshed when needed, never written in errors or logs.

The owner's address is a parameter (`to`): GitHub does not reliably expose the email of a repository owner.

## Setup

1. Root `.env`: `HOOK_POLL_SECONDS=5`, plus `OAUTH_GITHUB_*` and `OAUTH_GOOGLE_*`. If the Google OAuth client is in Testing mode, the Google account must be one of its test users (Gmail scope).
2. `api/Area/.env`: `GITHUB_TOKEN=github_pat_...`, a fine-grained token with Issues read and write on the repository. Bruno uses it only to open and close test issues.
3. Bruno environment `Local`: set `githubRepository` and `ownerEmail`.
4. `docker compose up --build -d`, then `docker compose ps`: `server`, `worker` and `beat` are running.

## Test with Bruno

| Step | Request | Expected |
| --- | --- | --- |
| 1 | `auth/Register` (or `Login`) | 201, token kept |
| 2 | `subscriptions/Authorize`, open the printed address, accept | GitHub redirects to `localhost:4000/services/callback/github` (404 page for now) |
| 3 | `subscriptions/Callback`, paste the full address of that page | 201 |
| 4 | `subscriptions/Authorize Google`, then `Callback Google` the same way | 201 |
| 5 | `subscriptions/List` | `github` and `google` |
| 6 | `workflows/Create bug mail`, then wait one check | 201 |
| 7 | `github/Open bug issue`, then `github/Open other issue` | 201 each |
| 8 | Wait one check, then `workflows/Latest executions` | `trigger -> is_bug -> mail_owner` for the bug, `trigger -> is_bug` for the other one |
| 9 | Mailbox of `ownerEmail` | one mail "Nouveau bug sur ..." |
| 10 | `github/Close test issues`, `workflows/Disable` | cleanup |

## Troubleshooting

- No execution: `docker compose logs beat worker`. Beat prints `Sending due task poll-workflows`; the worker prints `Trigger of workflow N failed: ...` when GitHub refuses.
- `Subscribe to github` or `Subscribe to google` in a step: the workflow belongs to an account without that subscription.
- `Gmail answered 403`: the Google subscription lacks the Gmail scope, or the account is not a test user of the OAuth client.
