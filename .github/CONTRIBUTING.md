# Contributing

To add a Service, an Action or a REAction, read [HOWTOCONTRIBUTE.md](../HOWTOCONTRIBUTE.md).

## Setup

Install Node.js 24, Python 3.12+, PostgreSQL, [lefthook](https://lefthook.dev) and [gitleaks](https://github.com/gitleaks/gitleaks/releases) (without it, commits are rejected). From the repository root:

```bash
lefthook install
npm install
npm run server:install
cp .env.example .env
```

Create the database (`sudo -u postgres psql`):

```sql
CREATE ROLE area_user WITH LOGIN PASSWORD 'choose-a-password';
CREATE DATABASE area_db OWNER area_user;
```

In `.env`, set `POSTGRES_PASSWORD` and a `DJANGO_SECRET_KEY` from `python3 -c "import secrets; print(secrets.token_urlsafe(50))"`. Then `npm run server:migrate`.

Team members get the shared development values from Infisical instead of filling `.env` by hand: see [Secrets](#secrets).

Without Docker for the server, start the mail server with `docker compose up -d mailpit`: registration sends a confirmation email, readable on http://localhost:8025.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | server (8000) and web (4000) |
| `npm run mobile` | mobile client with Expo |
| `npm start` | the whole stack with Docker, without the APK, in the background, then its logs |
| `npm stop` | stops the stack, the data is kept |
| `npm run secrets` | replace `.env` with the shared development secrets |
| `npm run server:migrations` / `server:migrate` | create / apply migrations |
| `npm run server:test` | server tests |
| `npm run lint` | lint everything |

Dependencies: `npm install <pkg> -w app/web`, `npx expo install <pkg>` in `app/mobile`, or `pip install` then `pip freeze > app/server/requirements.txt`. Commit the lock file.

## Git

- `main`: stable, only `dev` is merged into it. `dev`: integration, no direct commits.
- One branch per task from `dev`: `type/short-description`.
- Commits: `type(scope): description`, lowercase, imperative, 72 characters max. Types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.
- Pull requests target `dev`, with a title in the same format, a test procedure, `Closes #<issue>`, one review and a green CI. Merge with a merge commit.

## Secrets

Never commit a secret: password, API key, OAuth client secret, token, private key, Android keystore. Never put one in a `VITE_` variable: it ends up in the browser. Never use `--no-verify`: gitleaks scans every commit, then the whole history in the CI.

| File | Content | In Git |
| --- | --- | --- |
| `.env` | real values, one file at the repository root for the whole project | no |
| `.env.example` | every variable, with a harmless placeholder | yes |
| `.infisical.yaml` | link to the Infisical project, no secret | yes |

### Without Infisical

The project does not need Infisical. `cp .env.example .env` is enough to start; services without a client id are disabled.

### With Infisical (team only)

The shared development secrets are in [Infisical](https://app.infisical.com): US region, project `Area`, environment `dev`.

First time:

1. Ask a teammate for an invitation to the project.
2. Install the CLI: `npm install -g @infisical/cli`.
3. From the repository root, run `npm run login` and choose **Infisical Cloud (US Region)**.

Then, now and each time a secret changes, from the repository root:

```bash
npm run secrets
```

It **replaces the whole `.env`**: a value changed only in your `.env` is lost. Restart the stack to apply the new values.

### Add or change a variable

1. Add it to `.env.example` with a comment and a placeholder.
2. Read it in `app/server/config/settings.py`, and pass it to the containers in `x-server-environment` of `docker-compose.yml`.
3. Add the real value in Infisical, environment `dev`.
4. Tell the team to run `npm run secrets`.

Never call `infisical` from a Dockerfile or `docker-compose.yml`: the stack must start from `.env` alone.

### If a secret was pushed

Removing the commit is not enough, it may already have been copied.

1. Revoke it at the service that issued it.
2. Put the new value in Infisical, and tell the team to run `npm run secrets`.
3. Record the revocation in `docs/security/`: date, service, proof. Never the secret.
