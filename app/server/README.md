# AREA server

Django application server and Celery worker, backed by PostgreSQL and Redis. Only the Django administration is available for now.

Run these commands from the **root of the repository**. They need a PostgreSQL database and a root `.env` file, see [CONTRIBUTING.md](../../.github/CONTRIBUTING.md#server-django).
Django application server and Celery worker, backed by PostgreSQL and Redis. It exposes a REST API described with OpenAPI, local login with email and password, login with Google (OpenID Connect) and GitHub (OAuth 2.0), and the Django administration.

Run every command from the **root of the repository**. They need a PostgreSQL database and a root `.env` file, see [CONTRIBUTING.md](../../.github/CONTRIBUTING.md#server-django).

## Commands

| Command | What it does |
| --- | --- |
| `npm run server:install` | creates `app/server/.venv` and installs `requirements.txt` |
| `npm run server:migrate` | applies the migrations |
| `npm run server:superuser` | creates an administrator |
| `npm run server` | starts the server on http://localhost:8000 |
| `npm run server:test` | runs the tests (none yet) |
| `npm run server:migrations` | creates the migrations after a model change |
| `npm run server:migrate` | applies the migrations |
| `npm run server:superuser` | creates an administrator (asks for the email first) |
| `npm run server` | starts the server on http://localhost:8000 |
| `npm run server:test` | runs the tests |
| `npm run server:lint` | checks the code with ruff |

To start a worker and the beat by hand, with Redis on `localhost:6379`, in two terminals:

```bash
cd app/server
.venv/bin/celery -A config worker --loglevel=info
.venv/bin/celery -A config beat --loglevel=info
```
With Docker, the server applies the migrations when it starts:

```bash
docker compose up --build -d
docker compose exec server python manage.py test
docker compose exec server python manage.py createsuperuser
```

> **Breaking change.** The project uses a custom user model (`accounts.User`). A database created before it must be recreated: `docker compose down -v`, or drop and recreate `area_db` locally.

## Useful addresses

| Address | Content |
| --- | --- |
| http://localhost:8000/admin | Django administration, staff only |
| http://localhost:8000/api/docs | Swagger UI, to read and try the API |
| http://localhost:8000/api/schema | OpenAPI description |

## Layout

```
app/server/
├── config/            project settings, root URLs, Celery
├── accounts/          users and authentication
│   ├── models.py      User, ExternalIdentity, OAuthState
│   ├── authentication.py   "Authorization: Bearer <token>" header
│   ├── views.py       API endpoints
│   ├── oauth.py       login flow shared by Google and GitHub (state, PKCE, account linking), reused by services
│   ├── oidc.py        OpenID Connect: checks the Google id_token
│   └── test_*.py      tests
├── services/          services the user subscribes to
│   ├── models.py      ServiceSubscription (one per user and service)
│   ├── fields.py      EncryptedTextField: tokens encrypted before reaching the database
│   ├── oauth.py       subscription flow, token refresh and revocation
│   ├── api.py         requests to a service API with the user's tokens
│   ├── nodes/         Actions and REActions, one module per service
│   ├── views.py       API endpoints
│   └── test*.py       tests
└── workflows/         workflows and their engine
    ├── models.py      Workflow, Node, Edge, HookState, ProcessedEvent, Execution, ExecutionStep
    ├── registry.py    NodeType (interface of every Action, REAction and built-in node), @register
    ├── nodes.py       built-in nodes: timer.every, condition.compare
    ├── validation.py  checks run when a workflow is saved
    ├── engine.py      runs a workflow: execute, handle_event
    ├── tasks.py       hooks: Celery tasks started by the beat
    ├── views.py       API endpoints and about.json
    └── test*.py       tests
```

## API

Every endpoint needs the header `Authorization: Bearer <token>`, unless it is marked as public. Errors are returned as `{"detail": "..."}` or, for invalid fields, as `{"<field>": ["..."]}`.

| Method | Path | Public | What it does |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | yes | creates an account, returns `{token, user}` |
| POST | `/api/auth/login` | yes | logs in with email and password, returns `{token, user}` |
| POST | `/api/auth/logout` | | revokes the token |
| GET | `/api/auth/me` | | returns the logged-in user |
| POST | `/api/auth/delete` | | deletes the account and everything it owns |
| GET | `/api/auth/oauth/<provider>/authorize` | yes | starts a Google or GitHub login, returns `{authorization_url, state}` |
| POST | `/api/auth/oauth/<provider>/callback` | yes | ends the login with `{code, state}`, returns `{token, user}` |
| GET | `/api/subscriptions` | | lists the services the user subscribed to |
| GET | `/api/subscriptions/<service>/authorize` | | starts a subscription, returns `{authorization_url, state}` |
| POST | `/api/subscriptions/<service>/callback` | | ends the subscription with `{code, state}`, returns the subscription |
| DELETE | `/api/subscriptions/<service>` | | revokes the tokens and deletes the subscription |
| GET | `/about.json` | yes | services with their Actions and REActions and their parameters (see "Catalogue") |
| GET | `/api/node-types` | | every node type: kind, description, parameters, published keys |
| GET, POST | `/api/workflows` | | lists or creates the user's workflows |
| GET, PUT, PATCH, DELETE | `/api/workflows/<id>` | | reads, replaces, changes (`name`, `enabled`) or deletes a workflow |
| GET | `/api/workflows/<id>/executions` | | the 50 latest runs, newest first, with their steps |

`<provider>` and `<service>` are `google` or `github`. The full description, with every field and error, is in Swagger UI.

### Local accounts

- The email is the login. It is stored in lowercase and is unique without regard to case.
- Passwords go through the Django validators: minimum length, common passwords, similarity with the email or username.
- A disabled account (`is_active = False`) cannot log in.

### Account deletion

Deleting an account asks for a confirmation, so that a stolen token alone cannot delete it:

- an account with a password sends `{"password": "..."}`;
- an account created through Google or GitHub has no password and sends `{"email": "..."}`.

The deletion cascades to the token, the external identities and every object owned by the user.

## Login with Google and GitHub

| Provider | Protocol | How the user is identified |
| --- | --- | --- |
| Google | OpenID Connect | the `id_token` signed by Google, checked by the server in `oidc.py` |
| GitHub | OAuth 2.0 only | the GitHub API (`/user` and `/user/emails`), called with the access token |

Both use the authorization code flow with PKCE (S256). This login only proves who the user is: the provider tokens are not kept. Acting on the user's behalf in a service (Gmail, GitHub issues) is a separate flow, see [Service subscriptions](#service-subscriptions).

### Flow

1. The client calls `GET /api/auth/oauth/<provider>/authorize?redirect_uri=<client page>` and keeps the returned `state`.
2. The client sends the user to `authorization_url`. The user logs in at the provider.
3. The provider sends the user back to `redirect_uri?code=...&state=...`. The client checks that `state` is the one it kept.
4. The client calls `POST /api/auth/oauth/<provider>/callback` with `{code, state}` and stores the returned token.

### What the server checks

- `redirect_uri` belongs to `OAUTH_ALLOWED_REDIRECT_URIS`.
- `state` was issued by the server, is used once, and is less than 10 minutes old.
- The code exchange sends the PKCE `code_verifier`.
- Google only: the `id_token` is signed by Google (RS256, Google public keys), its issuer is Google, its audience is our client id, it has not expired, and it carries the `nonce` of this login attempt.

### Linking an external identity to a local account

1. The provider identity (`sub` for Google, numeric id for GitHub) is already linked: the user is logged in to that account.
2. Otherwise, a local account has the same email **and** the provider verified that email: the identity is linked to that account.
3. Otherwise, a new account is created, without a local password.

An email the provider did not verify is never used, because it could belong to someone else. Two different emails give two different accounts.

### Provider setup

**Google**: in [Google Cloud](https://console.cloud.google.com/auth/clients), create an OAuth client of type "Web application" with the redirect URI `http://localhost:4000/auth/callback/google`. While the app is in "Testing" mode, add every tester in "Audience".

**GitHub**: in [Developer settings > OAuth Apps](https://github.com/settings/developers), create an OAuth App with the callback URL `http://localhost:4000`. GitHub accepts every page under it, so the same app serves the login (`/auth/callback/github`) and the subscription (`/services/callback/github`).

Put the client ids and secrets in the root `.env`, never in the code. A provider without a client id is disabled.

### Try it by hand

The Bruno collection in `api/Area` has the requests **OAuth Authorize** and **OAuth Callback**:

1. run OAuth Authorize and open `authorization_url` in a browser;
2. log in, then copy the whole address the browser lands on;
3. paste it in the body of OAuth Callback and run it within a few minutes;
4. run Me to check the login.

## Service subscriptions

Hooks act on the user's behalf while nobody is connected, so the server keeps a delegated access to each service the user subscribes to.

| Service | Scopes | Refresh token | Revocation |
| --- | --- | --- | --- |
| `github` | `repo` | none, GitHub OAuth App tokens do not expire | `DELETE /applications/<client_id>/token`, this token only |
| `google` | `gmail.readonly`, `gmail.send` | yes (`access_type=offline`) | `POST https://oauth2.googleapis.com/revoke` |

The OAuth clients are the ones of the login (`OAUTH_GOOGLE_*`, `OAUTH_GITHUB_*`).

### Flow

Same as the login, with the user's token in `Authorization`:

1. `GET /api/subscriptions/<service>/authorize?redirect_uri=<client page>` returns `{authorization_url, state}`.
2. The user accepts at the provider, which sends them back to `redirect_uri?code=...&state=...`.
3. `POST /api/subscriptions/<service>/callback` with `{code, state}` stores the tokens. Subscribing again replaces them.

On top of the login checks (state used once and less than 10 minutes old, PKCE, allowed `redirect_uri`):

- the attempt belongs to the user who started it: another user, or the login callback, cannot end it;
- every requested scope must be granted: Google lets the user untick some.

### Tokens

- **Encrypted**: the access and refresh tokens are encrypted with Fernet (AES + HMAC) before reaching the database. The key is derived from `DJANGO_SECRET_KEY`. After a key rotation, put the old key in `SECRET_KEY_FALLBACKS` to keep the tokens readable; without it, users have to subscribe again.
- **Never shown**: not in the API responses, the admin, the logs, nor the text of a subscription.
- **Refreshed before expiry**: the code that calls a service gets its token with `services.oauth.get_access_token(subscription)`. A token that expires within a minute is refreshed first, with the row locked so two workers never refresh together. A refused refresh raises `OAuthError`: the user has to subscribe again.
- **Revoked on unsubscribe**: `DELETE /api/subscriptions/<service>` revokes the tokens at the provider, then deletes the subscription. If the provider cannot be reached, the subscription is still deleted and a warning is logged; the user can revoke the access from the provider settings.

### Provider setup

On top of the [login setup](#provider-setup):

- **Google**: add the redirect URI `http://localhost:4000/services/callback/google` to the OAuth client, enable the Gmail API in the project, and add the two Gmail scopes in "Data access".
- **GitHub**: nothing more if the callback URL is `http://localhost:4000`.

Add the client pages to `OAUTH_ALLOWED_REDIRECT_URIS`.

### Add a service

1. Add an entry to `SERVICES` in `services/oauth.py`: authorization and token URLs, scopes, extra parameters and a revocation function.
2. Add its OAuth client to `OAUTH_PROVIDERS` in `config/settings.py`, read from the environment, and to `.env.example`.
3. Add the client page that receives the code to `OAUTH_ALLOWED_REDIRECT_URIS`.

### Try it by hand

The Bruno folder `subscriptions` in `api/Area`, with the `service` variable set to `github` or `google`:

1. log in with **Login** to get a token;
2. run **Authorize** and open `authorization_url` in a browser;
3. accept, then copy the whole address the browser lands on;
4. paste it in the body of **Callback** and run it within a few minutes;
5. run **List**, then **Delete** to unsubscribe.

## Workflows

A workflow is a trigger (an Action), followed by reactions (REActions), with at most one condition that splits the chain in two branches. Each node is an instance of a node type from the registry.

Example, the MVP demonstration: when an issue is opened, a bug gets a label and an answer, any other issue an answer.

```json
{
  "name": "Triage new issues",
  "enabled": true,
  "nodes": [
    {"name": "trigger", "service": "github", "action": "issue_opened", "parameters": {"repository": "owner/name"}},
    {"name": "is_bug", "service": "condition", "action": "compare",
     "parameters": {"value": "{{ trigger.title }}", "operator": "contains", "expected": "bug"}},
    {"name": "label", "service": "github", "action": "add_label",
     "parameters": {"repository": "owner/name", "issue": "{{ trigger.number }}", "label": "bug"}},
    {"name": "answer_bug", "service": "github", "action": "comment_issue",
     "parameters": {"repository": "owner/name", "issue": "{{ trigger.number }}",
                    "text": "Thanks @{{ trigger.author }}, the bug is now labelled ({{ label.labels }})."}},
    {"name": "answer_other", "service": "github", "action": "comment_issue",
     "parameters": {"repository": "owner/name", "issue": "{{ trigger.number }}", "text": "Thanks, we will read it soon."}}
  ],
  "edges": [
    {"source": "trigger", "target": "is_bug"},
    {"source": "is_bug", "target": "label", "branch": "true"},
    {"source": "label", "target": "answer_bug"},
    {"source": "is_bug", "target": "answer_other", "branch": "false"}
  ]
}
```

- Nodes and links are rows: there is no maximum of reactions.
- Links name their nodes, since the client does not know their ids before the save. The server sets the `kind` of each node from its node type.
- A save replaces all the nodes and links at once. `PATCH {"enabled": false}` changes nothing else.
- A value published by an earlier node is written `{{ node.key }}` in a parameter.

### Checks at save time

A workflow that is stored can always run. Every save is refused with a message for each problem (`{"non_field_errors": [...]}`) when:

- **structure**: there is not exactly one trigger, no reaction, more than one condition; a node leads to the trigger; a node has two next nodes; a branch is set on a link that does not leave a condition; the condition lacks a node on its `true` or `false` branch; two branches merge; a node is not linked to the trigger;
- **parameters**: one is missing or unknown, or its value is refused by the node type (timer minutes, condition operator, GitHub repository or issue number);
- **references**: `{{ node.key }}` names a node that does not run before (unknown, later, or on the other branch), or a key that node does not publish.

Anything else between `{{ }}` stays plain text.

### Execution

`workflows.engine` runs a workflow for one event of its trigger:

| Rule | Behaviour |
| --- | --- |
| Order | nodes run along the links; after the condition, only the branch matching its result runs |
| Substitution | `{{ node.key }}` is replaced by the published value, as text only: nothing is ever evaluated, and a replaced value is not read again. Numbers, booleans and lists use their JSON spelling (`true`, `["a"]`). |
| Missing value | a key missing from what a node published, or a `null` value, becomes an empty text; the step lists these references in `inputs.missing` |
| Failure | the first failing node stops the execution: the nodes after it do not run, and the reactions that already ran are not undone |
| History | every node that ran gives a step with its inputs, outputs, status and error, saved as soon as it ends |
| Once per event | `handle_event(workflow, event_id, data)` records the event before running: an event starts a workflow at most once, even with two workers. If the worker stops during the run, the event is not run again: repeating reactions that already ran (an email) is worse than missing the rest. |

Hooks call `handle_event` with the events returned by the `poll` of the trigger node type, see [Hooks](#hooks).

### Node types

| Node type | Kind | Parameters | Publishes |
| --- | --- | --- | --- |
| `timer.every` | trigger | `minutes` | `date`, `time` (UTC) |
| `condition.compare` | condition | `value`, `operator` (`equals`, `not_equals`, `contains`, `not_contains`, `greater_than`, `less_than`), `expected` | `result` |
| `github.issue_opened` | trigger | `repository` | `number`, `title`, `body`, `author`, `url` |
| `github.comment_issue` | reaction | `repository`, `issue`, `text` | `url` |
| `github.add_label` | reaction | `repository`, `issue`, `label` | `labels` |

Text comparisons ignore case; `greater_than` and `less_than` compare numbers. The GitHub nodes need a GitHub subscription; their first check only remembers the newest issue, so the issues that already exist never start the workflow.

To add a node type, follow [HOWTOCONTRIBUTE.md](../../.github/HOWTOCONTRIBUTE.md). Two node types with the same service and action, or an unknown kind, stop the server at startup.

### Catalogue

`GET /about.json` (public) lists what the server offers, generated from the registry:

```json
{
  "version": 1,
  "client": {"host": "10.0.0.7"},
  "server": {
    "current_time": 1781400000,
    "services": [
      {"name": "github",
       "actions": [{"name": "issue_opened", "description": "...", "parameters": {"repository": "..."}}],
       "reactions": [{"name": "comment_issue", "description": "...", "parameters": {"...": "..."}}]}
    ]
  }
}
```

- `version` is raised when a field is renamed or removed; a new field keeps it.
- Conditions belong to the engine and are not listed. `/api/node-types` (logged in) gives every node type with its kind, published keys and whether it needs a subscription: the builder uses it.

### Hooks

An enabled workflow starts on its own: nobody has to call the engine.

| Step | Where | What it does |
| --- | --- | --- |
| 1 | `beat` container | sends `check_hooks` every `HOOK_INTERVAL_SECONDS` (60 by default) |
| 2 | worker, `check_hooks` | queues one `check_workflow` per enabled workflow |
| 3 | worker, `check_workflow` | calls `poll` on the trigger with the `HookState` of the workflow, saves the new state, queues one `run_event` per new event |
| 4 | worker, `run_event` | calls `handle_event`, which runs the workflow once per event |

- **One check at a time**: `check_workflow` marks the workflow as checked in a single query, and does nothing if it was checked less than half an interval ago. A tick delivered twice, or two workers, never poll the same workflow twice.
- **A failing service**: the error is logged, the state is kept, and the same events are found again at the next tick. The other workflows are not delayed, since each one has its own task.
- **Worker stopped**: the events already found wait in Redis until a worker takes them. `run_event` is acknowledged at the end only, so an event whose run was cut is delivered again; `handle_event` then refuses to run it a second time (see "Once per event"). A tick that no worker took within an interval is dropped: the next one checks the same triggers.
- **Workflow edited**: replacing the nodes, or enabling the workflow again, deletes its `HookState`. The trigger starts over: a GitHub trigger only remembers the newest issue again, so the issues opened while the workflow was disabled never start it.
- **A single beat**: two `beat` containers would send every tick twice. The check above protects the workflows, but keep one.

The executions are in `GET /api/workflows/<id>/executions`. To watch the hooks:

```bash
docker compose logs -f beat worker
```

## Configuration

| Variable | Default | Role |
| --- | --- | --- |
| `DJANGO_SECRET_KEY` | none, required | Django secret key |
| `DJANGO_DEBUG` | `False` | debug mode, for local development only |
| `POSTGRES_DB`, `POSTGRES_USER` | `area_db`, `area_user` | database and user |
| `POSTGRES_PASSWORD` | empty | database password |
| `POSTGRES_HOST`, `POSTGRES_PORT` | `localhost`, `5432` | database address |
| `DJANGO_ALLOWED_HOSTS` | `localhost,127.0.0.1` | accepted host names, separated by commas |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:4000` | web origins allowed to call the server |
| `CELERY_BROKER_URL` | `redis://localhost:6379/0` | Celery broker |
| `HOOK_INTERVAL_SECONDS` | `60` | seconds between two checks of the triggers of the enabled workflows |
| `OAUTH_GOOGLE_CLIENT_ID`, `OAUTH_GOOGLE_CLIENT_SECRET` | empty | Google OAuth client, empty disables Google login and subscription |
| `OAUTH_GITHUB_CLIENT_ID`, `OAUTH_GITHUB_CLIENT_SECRET` | empty | GitHub OAuth App, empty disables GitHub login and subscription |
| `OAUTH_ALLOWED_REDIRECT_URIS` | the login pages `http://localhost:4000/auth/callback/<provider>` and the subscription pages `http://localhost:4000/services/callback/<service>` | client pages allowed to receive the code, separated by commas |

## Tests

```bash
npm run server:test
```

| File | What it covers |
| --- | --- |
| `accounts/tests.py` | user model: hashed password, unique email without regard to case, admin pages |
| `accounts/test_api.py` | register, login, logout, me, account deletion |
| `accounts/test_oauth.py` | login flow: state, PKCE, redirect address, account linking, GitHub |
| `accounts/test_oidc.py` | one test per attack on the Google id_token: forged signature, unsigned token, other audience, other issuer, expired token, wrong nonce |
| `services/tests.py` | tokens encrypted at rest, key rotation, one subscription per service, admin never shows the tokens |
| `services/test_oauth.py` | subscription flow (state bound to the user, scopes, PKCE), token refresh, list, revocation on unsubscribe |
| `services/test_github.py` | GitHub nodes: new issues only, pull requests left out, a reference cannot reach another API path, error messages; the MVP workflow saved and run |
| `workflows/tests.py` | models: no maximum of reactions, unique names, branches never merge, an event processed once, history kept |
| `workflows/test_registry.py` | registry, timer and condition nodes |
| `workflows/test_catalogue.py` | `about.json` format and version, `/api/node-types` |
| `workflows/test_api.py` | workflow API: create, read, replace, enable, delete, only one's own workflows |
| `workflows/test_validation.py` | one test per invalid structure, parameter and reference |
| `workflows/test_hooks.py` | beat schedule, a workflow runs on its own, disabled workflows skipped, one check at a time, failing trigger, event delivered twice, state reset on edit, GitHub issue end to end |
| `workflows/test_engine.py` | order, condition branches, substitution as text only, missing values, failure, history, once per event |

Google and GitHub are replaced by fakes in the tests: no real account or network access is needed.
