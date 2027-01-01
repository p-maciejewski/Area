# Contributing

To add a Service, an Action or a REAction, read [HOWTOCONTRIBUTE.md](../HOWTOCONTRIBUTE.md).

## Setup

The server, the database, Redis and the hooks only run in Docker. Install Docker with Compose, Node.js 24, [lefthook](https://lefthook.dev) and [gitleaks](https://github.com/gitleaks/gitleaks/releases) (without it, commits are rejected). From the repository root:

```bash
lefthook install
npm install
cp .env.example .env
npm start
```

The placeholders of `.env.example` are enough to start on your computer. Docker creates the database, and the server applies the migrations each time it starts.

Then create an administrator with `npm run server:superuser`.

Team members get the shared development values from Infisical instead of filling `.env` by hand: see [Secrets](#secrets).

## Commands

| Command | What it does |
| --- | --- |
| `npm start` | builds and starts the whole stack in the background, without the APK, then shows its logs. Ctrl+C only leaves the logs |
| `npm stop` | stops the stack, the data is kept |
| `npm run secrets` | replaces `.env` with the shared development secrets |
| `npm run server:superuser` | creates an administrator |
| `npm run server:migrations` | creates the migrations after a change in a `models.py` |
| `npm run server:test` / `server:lint` | server tests / ruff |
| `npm run web` | web client reloaded at each change. Run `docker compose stop web` first: both use port 4000 |
| `npm run mobile` | mobile client with Expo |
| `npm run mobile:apk` | builds the APK for an emulator, needed to test Google and GitHub, see the [mobile README](../app/mobile/README.md#expo-go-or-apk) |
| `npm run lint` | lints everything |
| `npm run check` | lint, server tests, web build and mobile types: run it before a pull request |

The `server:*` commands, `lint` and `check` need the stack to be running. The tests and ruff use the code of the image: run `npm start` again after a change.

Any other Django command: `docker compose exec server python manage.py <command>`.

Emails sent in development are readable on http://localhost:8025 (Mailpit).

Dependencies: `npm install <pkg> -w app/web`, `npx expo install <pkg>` in `app/mobile`, and commit the lock file. For the server, add the package with its exact version to `app/server/requirements.txt`, then run `npm start`.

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
