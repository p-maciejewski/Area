# AREA server

Django application server and Celery worker, backed by PostgreSQL and Redis. It exposes a REST API described with OpenAPI, local login with email and password, login with Google (OpenID Connect) and GitHub (OAuth 2.0), and the Django administration.

Run every command from the **root of the repository**. They need a PostgreSQL database and a root `.env` file, see [CONTRIBUTING.md](../../.github/CONTRIBUTING.md#server-django).

## Commands

| Command | What it does |
| --- | --- |
| `npm run server:install` | creates `app/server/.venv` and installs `requirements.txt` |
| `npm run server:migrations` | creates the migrations after a model change |
| `npm run server:migrate` | applies the migrations |
| `npm run server:superuser` | creates an administrator (asks for the email first) |
| `npm run server` | starts the server on http://localhost:8000 |
| `npm run server:test` | runs the tests |
| `npm run server:lint` | checks the code with ruff |

To start a worker by hand, with Redis on `localhost:6379`:

```bash
cd app/server
.venv/bin/celery -A config worker --loglevel=info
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
└── accounts/          users and authentication
    ├── models.py      User, ExternalIdentity, OAuthState
    ├── authentication.py   "Authorization: Bearer <token>" header
    ├── views.py       API endpoints
    ├── oauth.py       login flow shared by Google and GitHub (state, PKCE, account linking)
    ├── oidc.py        OpenID Connect: checks the Google id_token
    └── test_*.py      tests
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

`<provider>` is `google` or `github`. The full description, with every field and error, is in Swagger UI.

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

Both use the authorization code flow with PKCE (S256). This login only proves who the user is: the provider tokens are not kept. Acting on the user's behalf in a service (Gmail, GitHub issues) is a separate flow.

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

**GitHub**: in [Developer settings > OAuth Apps](https://github.com/settings/developers), create an OAuth App with the callback URL `http://localhost:4000/auth/callback/github`.

Put the client ids and secrets in the root `.env`, never in the code. A provider without a client id is disabled.

### Try it by hand

The Bruno collection in `api/Area` has the requests **OAuth Authorize** and **OAuth Callback**:

1. run OAuth Authorize and open `authorization_url` in a browser;
2. log in, then copy the whole address the browser lands on;
3. paste it in the body of OAuth Callback and run it within a few minutes;
4. run Me to check the login.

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
| `OAUTH_GOOGLE_CLIENT_ID`, `OAUTH_GOOGLE_CLIENT_SECRET` | empty | Google OAuth client, empty disables Google login |
| `OAUTH_GITHUB_CLIENT_ID`, `OAUTH_GITHUB_CLIENT_SECRET` | empty | GitHub OAuth App, empty disables GitHub login |
| `OAUTH_ALLOWED_REDIRECT_URIS` | `http://localhost:4000/auth/callback/google,http://localhost:4000/auth/callback/github` | client pages allowed to receive the login code, separated by commas |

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

Google and GitHub are replaced by fakes in the tests: no real account or network access is needed.