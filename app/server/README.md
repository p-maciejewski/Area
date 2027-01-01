# AREA server

Django + DRF server, Celery worker and beat, PostgreSQL and Redis. Everything runs in Docker: start the stack with `npm start` from the repository root ([CONTRIBUTING.md](../../.github/CONTRIBUTING.md#setup)).

| Command (from the root) | What it does |
| --- | --- |
| `npm run server:superuser` | creates an administrator |
| `npm run server:migrations` | creates the migrations, written in the repository |
| `npm run server:test` / `server:lint` | tests / ruff, on the code of the image: run `npm start` again after a change |
| `docker compose exec server python manage.py <command>` | any other Django command |
| `docker compose logs -f server worker beat` | logs of the server and the hooks |

The API is on http://localhost:8000. Migrations are applied when the server starts.

An administrator made with `server:superuser` can open `/admin` at once. To log in to the clients, tick **Email verified** on the account in `/admin`.

Addresses: `/admin` (staff only, see [Administration](#administration)), `/api/docs` (Swagger), `/api/schema` (OpenAPI).

## API

`Authorization: Bearer <token>` on every endpoint except the public ones. Errors: `{"detail": "..."}` or `{"<field>": ["..."]}`.

| Method | Path | Public | What it does |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | yes | returns the user and sends the confirmation email, no token |
| POST | `/api/auth/confirm` | yes | confirms the address (new account or new email) with the `{"token"}` of the email, valid 24 hours |
| POST | `/api/auth/confirm/resend` | yes | sends the email again; always 204 |
| POST | `/api/auth/login` | yes | returns `{token, user}`; 403 while the address is not confirmed |
| POST | `/api/auth/logout` | | revokes the token |
| GET | `/api/auth/me` | | the logged-in user and their preferences |
| PATCH | `/api/auth/me` | | changes `username`, `theme` (`light`, `dark`, `system`), `text_size` (`small`, `medium`, `large`), `language` (`en`, `fr`): only the fields sent |
| POST | `/api/auth/password` | | `{current_password, new_password}`; revokes the token and returns `{token, user}` with a new one |
| POST | `/api/auth/email` | | `{email, password}`; sends a link to the new address, which replaces the old one once opened |
| GET | `/api/auth/export` | | JSON file with everything AREA holds about the user, without the password and the tokens |
| POST | `/api/auth/delete` | | revokes the subscriptions and deletes the account; confirms with `{"password"}`, or `{"email"}` for accounts without a password |
| GET | `/api/auth/oauth/<provider>/authorize` | yes | starts a Google or GitHub login |
| POST | `/api/auth/oauth/<provider>/callback` | yes | ends it with `{code, state}`, returns `{token, user}` |
| GET | `/api/subscriptions` | | the user's subscriptions |
| GET | `/api/subscriptions/<service>/authorize` | | starts a subscription |
| POST | `/api/subscriptions/<service>/callback` | | ends it with `{code, state}` |
| DELETE | `/api/subscriptions/<service>` | | revokes and deletes |
| GET | `/about.json` | yes | services, Actions, REActions and parameters |
| GET | `/api/health` | yes | status of each dependency; 503 when a required one fails, see [health.md](../../docs/architecture/health.md) |
| GET | `/api/node-types` | | every node type, for the builder |
| GET, POST | `/api/workflows` | | list, create |
| GET, PUT, PATCH, DELETE | `/api/workflows/<id>` | | read, replace, change `name` / `enabled`, delete |
| GET | `/api/workflows/<id>/executions` | | 50 latest runs with their steps |

Login, account linking and token handling: [authentification.md](../../docs/architecture/authentification.md).

## Provider setup

- **Google**: an OAuth client "Web application" in [Google Cloud](https://console.cloud.google.com/auth/clients), redirect URIs `http://localhost:4000/auth/callback/google`, `/services/callback/google`, `/mobile/auth/callback` and `/mobile/services/callback/google`; enable the Gmail API, add the `gmail.readonly` and `gmail.send` scopes, and the testers while in "Testing".
- **GitHub**: an [OAuth App](https://github.com/settings/developers) with four redirect URIs: `http://localhost:4000/auth/callback/github`, `/services/callback/github`, `/mobile/auth/callback` and `/mobile/services/callback/github`. GitHub compares the whole address unless wildcard matching is on. Scope `repo`.

Google and GitHub send the code of the mobile app to `WEB_URL/mobile/...`: the web client forwards it to `mobile://...`, see [mobile.md](../../docs/architecture/mobile.md).

Client ids and secrets go in `.env`; a provider without a client id is disabled. Bruno requests to try both flows: `api/Area/auth` and `api/Area/subscriptions`.

## Workflows

One trigger, reactions, at most one condition splitting the chain into two branches that never merge. Nodes and links are rows (no maximum of reactions); links name their nodes; a save replaces them all. `{{ node.key }}` in a parameter reads a value published by an earlier node.

```json
{"name": "Triage", "enabled": true,
 "nodes": [
   {"name": "trigger", "service": "github", "action": "issue_opened", "parameters": {"repository": "owner/name"}},
   {"name": "is_bug", "service": "condition", "action": "compare",
    "parameters": {"value": "{{ trigger.title }}", "operator": "contains", "expected": "bug"}},
   {"name": "label", "service": "github", "action": "add_label",
    "parameters": {"repository": "owner/name", "issue": "{{ trigger.number }}", "label": "bug"}},
   {"name": "answer", "service": "github", "action": "comment_issue",
    "parameters": {"repository": "owner/name", "issue": "{{ trigger.number }}", "text": "Thanks, we will read it soon."}}],
 "edges": [
   {"source": "trigger", "target": "is_bug"},
   {"source": "is_bug", "target": "label", "branch": "true"},
   {"source": "is_bug", "target": "answer", "branch": "false"}]}
```

**Checked at save** (refused with `non_field_errors`): exactly one trigger, at least one reaction, at most one condition with both branches, no merge, every node linked to the trigger; parameters known and valid; every reference points to an earlier node on the same branch and a key it publishes.

**Execution rules** (`workflows/engine.py`, [ADR 0004](../../docs/adr/0004-workflow-failure-and-delivery.md)):

| Rule | Behaviour |
| --- | --- |
| Order | along the links; after the condition, only the matching branch |
| Substitution | text only, never evaluated; non-text values in JSON spelling |
| Missing value | empty text, listed in the step's `inputs.missing` |
| Failure | the first failing node stops the run; nothing is undone |
| History | one step per node run, saved as soon as it ends |
| Once per event | the event is recorded before the run: at most one run, even with two workers |

**Hooks** (`workflows/tasks.py`): every `HOOK_INTERVAL_SECONDS`, beat queues a check of each enabled workflow whose owner is active and that uses no disabled service; the worker polls its trigger, saves the state, and queues one run per new event. A workflow is never polled twice at once; a failing service keeps its state for the next tick; queued events survive a worker restart; editing or re-enabling a workflow resets its trigger. Keep a single beat. Logs: `docker compose logs -f beat worker`.

## Node types

| Node type | Kind | Parameters | Publishes |
| --- | --- | --- | --- |
| `timer.every` | trigger | `minutes` | `date`, `time` (UTC) |
| `condition.compare` | condition | `value`, `operator` (`equals`, `not_equals`, `contains`, `not_contains`, `greater_than`, `less_than`), `expected` | `result` |
| `github.issue_opened` | trigger | `repository` | `number`, `title`, `body`, `author`, `url` |
| `github.comment_issue` | reaction | `repository`, `issue`, `text` | `url` |
| `github.add_label` | reaction | `repository`, `issue`, `label` | `labels` |

Text comparisons ignore case. A trigger's first check only remembers what exists. `about.json` is generated from this registry (its `version` rises when a field is renamed or removed). New node type: [HOWTOCONTRIBUTE.md](../../HOWTOCONTRIBUTE.md).

## Administration

`/admin`, for staff accounts only. Reasons and limits: [ADR 0005](../../docs/adr/0005-administration-area.md).

| Page | What an administrator can do |
| --- | --- |
| Users | disable: login refused, current token refused, workflows stopped. Password and email cannot be changed |
| Services | disable: the workflows that use it stop, new subscriptions are refused, unsubscribing still works |
| Workflows | read the nodes, enable or disable |
| Service subscriptions, External identities, Executions | read or delete, without the tokens |
| Log entries | read the audit: who changed what, and when |

To disable several rows, select them and use the **Action** menu. A disabled object also stops the events already queued. **Events missed while disabled are ignored** when it is enabled again.

A new service gets its row in **Services** after the next start of the server, which runs `migrate`.

## Configuration

| Variable | Default | Role |
| --- | --- | --- |
| `DJANGO_SECRET_KEY` | required | secret key, also derives the token encryption key |
| `DJANGO_DEBUG` | `False` | development only |
| `POSTGRES_DB`, `_USER`, `_PASSWORD`, `_HOST`, `_PORT` | `area_db`, `area_user`, empty, `localhost`, `5432` | database |
| `DJANGO_ALLOWED_HOSTS` | `localhost,127.0.0.1` | accepted host names. With Docker, `localhost`, `127.0.0.1` and `server` are always added, and the default is `10.0.2.2` (Android emulator) |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:4000` | web origins |
| `CELERY_BROKER_URL` | `redis://localhost:6379/0` | broker |
| `HOOK_INTERVAL_SECONDS` | `60` | seconds between two trigger checks |
| `EXECUTION_RETENTION_DAYS` | `30` | days before the history of the runs is deleted, see [personal-data.md](../../docs/security/personal-data.md) |
| `OAUTH_GOOGLE_*`, `OAUTH_GITHUB_*` | empty | client id and secret; empty disables the provider |
| `MAIL_HOST`, `MAIL_PORT` | `localhost`, `1025` (`mailpit` with Docker) | SMTP server, without login or TLS |
| `DEFAULT_FROM_EMAIL` | `AREA <noreply@area.local>` | sender of the emails, not passed by `docker-compose.yml` |
| `WEB_URL` | `http://localhost:4000` | web client address in the emails and in the OAuth flow of the mobile app; a phone needs the address of the computer |
| `OAUTH_ALLOWED_REDIRECT_URIS` | the local login and subscription pages | client pages allowed to receive a code |

## Tests

`npm run server:test`. External services are mocked: no account or network needed. Coverage: accounts (model, API, email confirmation, settings, export, deletion and retention, OAuth flow, one test per attack on the Google `id_token`), services (encrypted tokens, subscription flow, refresh, revocation, GitHub nodes), workflows (models, registry, catalogue, API, validation, engine, hooks, administration), health (each failure named, bounded in time, nothing leaked).
