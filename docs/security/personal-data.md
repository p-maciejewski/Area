# Personal data (SEC-GDPR)

| Criterion of the subject | Where to see it |
| --- | --- |
| Inventory: purpose, location, retention | [Inventory](#inventory) |
| Export from the web client, machine readable | [Export](#export); done in the mobile app, still to be written in the web client |
| Deletion leaves nothing beyond what is documented | [Deletion](#deletion) |
| Deletion revokes or destroys the tokens of the services | [Deletion](#deletion) |
| Retention of the runs, stated and enforced | [Retention](#retention) |
| What deletion means for backups | [Backups](#backups) |

What AREA knows about its users, why, where and for how long, and how a user exports or deletes it without a developer.

## Inventory

| Data | Purpose | Where | Kept |
| --- | --- | --- | --- |
| Email, username, date of registration, last login | open and recognize the account, send the confirmation links | `accounts_user` | until the account is deleted; 7 days if the address is never confirmed |
| Password | local login | `accounts_user`, salted hash only | until the account is deleted |
| Theme, text size, language | display the clients as the user wants | `accounts_user` | until the account is deleted |
| Identity at Google or GitHub: provider, id, email | log in with this provider | `accounts_externalidentity` | until the account is deleted |
| AREA login token | recognize the requests of the user | `authtoken_token`; `sessionStorage` on the web, Android Keystore on mobile | until logout, a new password or the deletion |
| Login or subscription attempt | protect the OAuth2 flow | `accounts_oauthstate` | 10 minutes, then deleted within the hour |
| Tokens of the services, granted scopes | act for the user while they are away | `services_servicesubscription`, tokens encrypted | until the user unsubscribes or deletes the account |
| Workflows and their parameters | run the automations | `workflows_workflow`, `_node`, `_edge`, `_hookstate` | until the user deletes them, or the account |
| History of the runs: values received and produced by each step | show what each workflow did, understand a failure | `workflows_execution`, `_executionstep`, `_processedevent` | **30 days** (`EXECUTION_RETENTION_DAYS`) |
| Actions of the administrators on an account | audit asked by ENG-ADMIN | `django_admin_log` | 1 year; anonymized when the account is deleted |
| Session of an administrator | log in to `/admin` | `django_session` | 2 weeks |
| Event waiting to be processed | start the workflow | Redis | until a worker takes it, usually a few seconds |
| Id of the user, IP address of the requests to the web client | find the cause of a failure | logs of the containers | until the containers are removed (`npm stop`) |

**Data of other people**: the history of the runs also holds what a service sent, for example the author and the text of a GitHub issue. These people have no AREA account, which is why the history has the shortest period.

The services themselves (GitHub, Google) keep what a workflow sent them, for example a comment. AREA does not delete it.

## Export

`GET /api/auth/export` returns everything above that belongs to the user, as one JSON file. The code is in `accounts/export.py`, which lists the fields one by one.

Left out on purpose: the password hash and the tokens. They would open the account or a service to whoever finds the file. The export tells that they exist (`has_password`, `subscriptions`).

In the mobile app: **Settings**, **My data**. The user chooses the folder, and the app keeps no copy (`app/mobile/src/lib/export.ts`).

## Deletion

`POST /api/auth/delete`, confirmed with the password, or with the email for an account created with Google or GitHub. In the mobile app: **Settings**, **Delete my account**. An administrator who deletes a user in `/admin` goes through the same code (`accounts/deletion.py`):

1. The tokens are revoked at each service, all at once.
2. The name of the user is replaced by `deleted account` in the audit.
3. The user is deleted with everything they own.

| Kept on purpose | Why |
| --- | --- |
| Line of the audit: date, action, administrator, id of the account | support must answer for what it did; the id no longer leads to anyone |
| `Account <id> deleted` in the logs of the server | delete the account again after a restore (see [Backups](#backups)) |

A service that does not answer does not prevent the deletion: the tokens are destroyed in AREA, and the failure is logged. The user can still remove the access in the settings of that service.

## Retention

Celery beat runs `accounts.tasks.purge_old_data` every hour. To run it at once:

```bash
docker compose exec worker celery -A config call accounts.tasks.purge_old_data
docker compose logs --tail=20 worker | grep purge_old_data
```

The second command shows how many rows were deleted, by kind.

An account whose address was never confirmed is deleted after 7 days: it was never used, and the address may belong to someone who asked for nothing. An account that an administrator creates in `/admin` follows this rule too, unless **Email verified** is ticked.

## Backups

AREA makes no backup of the database by itself. Rule for whoever makes one (`pg_dump`):

- a backup is deleted after **30 days** at most, so a deleted account disappears from every backup within 30 days;
- it is stored encrypted, and never in the repository;
- after a restore, the accounts deleted since the backup are deleted again: their ids are in the logs of the server (`Account <id> deleted`), outside the database. Removing the containers removes these logs: a server in production must keep a copy for 30 days.

## Evidence

The attack scenario, how to replay it and what we observed: [gdpr-evidence.md](gdpr-evidence.md).

## Limits

- The messages, issues or comments that a workflow created at a service stay there.
- Revoking a GitHub token removes the access of this token. The application can stay listed in the GitHub settings until the user removes it.
- An administrator who deletes their own account removes their lines from the audit. Disable the account of an administrator instead.
- The export is built in memory: about 50 MB and 6 seconds for a workflow that runs every minute for 30 days.
- The logs are limited by the life of the containers, not by a number of days.
