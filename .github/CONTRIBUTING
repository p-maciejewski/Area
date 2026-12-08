# Contributing

To add a Service, an Action or a REAction, read [HOWTOCONTRIBUTE.md](../HOWTOCONTRIBUTE.md).

## Setup

Install Node.js 24, Python 3.12 or later, PostgreSQL, [lefthook](https://lefthook.dev) and [gitleaks](https://github.com/gitleaks/gitleaks/releases). Without gitleaks, every commit is rejected.

Run everything from the **root of the repository**:

```bash
lefthook install
npm install
npm run server:install
cp .env.example .env
```

### Server (Django)

Create the database with `sudo -u postgres psql`:

```sql
CREATE ROLE area_user WITH LOGIN PASSWORD 'choose-a-password';
CREATE DATABASE area_db OWNER area_user;
```

Fill in `.env`: `POSTGRES_PASSWORD` is the password above, and `DJANGO_SECRET_KEY` comes from:

```bash
python3 -c "import secrets; print(secrets.token_urlsafe(50))"
```

Then run `npm run server:migrate`.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | server (port 8000) and web client (port 4000) |
| `npm run server` / `npm run web` | only one of them |
| `npm run mobile` | mobile client, to open with Expo Go |
| `npm run server:migrations` | creates the migrations after a model change |
| `npm run server:migrate` | applies the migrations |
| `npm run server:superuser` | creates an administrator |
| `npm run server:test` | runs the server tests |
| `npm run lint -w app/web` | checks the web code |
| `docker compose up --build` | starts the whole stack |

After a `git pull`, run `npm install`, `npm run server:install` and `npm run server:migrate`.

### Add a dependency

| Part | Command |
| --- | --- |
| Web | `npm install <package> -w app/web` |
| Mobile | `npx expo install <package>`, from `app/mobile` |
| Server | `app/server/.venv/bin/pip install <package>`, then `app/server/.venv/bin/pip freeze > app/server/requirements.txt` |

Commit `package-lock.json` or `requirements.txt` with the change.

## Branches

- `main`: stable versions. Only `dev` is merged into it.
- `dev`: integration. No direct commits.
- `type/short-description`: one branch per task, created from `dev`.

```bash
git switch dev
git pull
git switch -c feat/oauth-login
```

## Commits

Format: `type(scope): description`. The scope is optional.

```
feat(server): add github oauth login
fix(auth): reject expired tokens
docs: explain the database setup
```

- **Types**: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.
- Lowercase, imperative ("add", not "added"), no final period, 72 characters maximum.
- One commit, one change.

A Git hook and the CI check the format.

## Pull requests

1. Target `dev`, with a title in the commit format.
2. Explain what changes and how to test it. Link the issue with `Closes #12`.
3. Wait for one review and a green CI.
4. Choose **Create a merge commit**, then delete the task branch.

The CI checks secrets, commit messages and the server startup. It does not check the clients yet: run the lint and `npm run build -w app/web` yourself.

## Secrets

- Never commit a password, a key or a token. Put it in `.env`, which Git ignores.
- Add every new variable to `.env.example`, with a fake value.
- Never put a secret in a `VITE_` variable: it is visible in the browser.
- Do not skip the hooks with `--no-verify`.

**If a secret was pushed**: replace it immediately, tell the team, and record it in `docs/`. Removing the commit is not enough.