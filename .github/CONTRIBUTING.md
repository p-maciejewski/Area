# Contributing

To add a Service, an Action or a REAction, read [HOWTOCONTRIBUTE.md](HOWTOCONTRIBUTE.md).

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

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | server (8000) and web (4000) |
| `npm run mobile` | mobile client with Expo |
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

Never commit a secret: put it in `.env` and a fake value in `.env.example`. Never in a `VITE_` variable. Never `--no-verify`. A pushed secret is revoked first, then recorded in `docs/`.