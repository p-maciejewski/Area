# Secrets management (SYS-SECRETS)

A secret is a password, an API key, an OAuth client secret, a token or a private key. It reaches the containers through the environment only: never through the source, the images or the logs.

| Secret | Where it lives | How it reaches the product |
| --- | --- | --- |
| `DJANGO_SECRET_KEY`, `POSTGRES_PASSWORD`, OAuth client secrets | `.env`, ignored by Git; Infisical for the team | `x-server-environment` in `docker-compose.yml` |
| Google and GitHub tokens of the users | database, encrypted (`services/fields.py`) | read by `services/oauth.py` only |
| AREA tokens of the users | database | `Authorization` header |

## Protections

| Risk | Protection | Where |
| --- | --- | --- |
| A secret is committed | gitleaks on each commit, then in the CI: the commits of a pull request, the whole history on each push | `.lefthook/pre-commit/secrets.sh`, `.github/workflows/leaks.yml` |
| A secret ends up in an image | `.env` is excluded from the build; the key used by `collectstatic` is a placeholder | `.dockerignore`, `app/server/.dockerignore`, `app/server/Dockerfile` |
| A secret ends up in the browser | the only variable built in the web client is `VITE_API_URL`, a public address | `app/web/Dockerfile` |
| A secret is written in a log | log messages hold an id, never a token; some errors are logged in full, so the logs of a run are searched (evidence 4) | `services/oauth.py`, `workflows/tasks.py`, `health/checks.py` |
| A secret is missing or unclear | `.env.example` describes each variable, with a harmless placeholder; the stack refuses to start without the two required ones | `.env.example`, `docker-compose.yml` |

If a secret leaks anyway: [what to do](../../.github/CONTRIBUTING.md#if-a-secret-was-pushed).

## Evidence

### 1. The history is clean

```bash
git fetch --all
gitleaks git . --redact --verbose
```

| Date | Commit | Version | Result |
| --- | --- | --- | --- |
| 2026-12-30 | `e164df6`, all branches of the mirror repository | gitleaks 8.28.0 | 112 commits scanned, no leaks found |

No secret had to be revoked so far. A revocation is recorded here: date, service, proof, never the secret.

### 2. A fresh clone starts from the example file

```bash
git clone -b dev git@github.com:p-maciejewski/Area.git AreaTest
cd AreaTest
cp .env.example .env
echo "COMPOSE_PROJECT_NAME=area-test" >> .env
npm start
```

Expected: `STACK OK` in the logs, with `google` and `github` in `disabled`. An account created on http://localhost:4000 receives its email on http://localhost:8025.

Clean up with `docker compose -p area-fresh down -v`. Without `-p area-fresh`, this command deletes the real database.

| Date | Commit | Result |
| --- | --- | --- |
| 2026-12-30 | `e164df6` | started from `.env.example` alone, `STACK OK`, account created and email received |

### 3. The images hold no secret

```bash
docker compose run --rm --no-deps server sh -c 'ls /app/.env'
docker history --no-trunc area-server | grep -iE 'secret|password'
```

Expected: `No such file or directory`, then a single line with the placeholder `DJANGO_SECRET_KEY=collectstatic-only`.

| Date | Commit | Result |
| --- | --- | --- |
| 2026-12-30 | e164df6 | no `.env` in the image; only the placeholder `collectstatic-only` in its history |

### 4. The logs of a full run hold no secret

Log in with Google or GitHub, subscribe to a service, let a workflow run, then from the repository root:

```bash
docker compose logs --no-color > /tmp/area.log

# The secrets of .env: prints the name of the variable, never its value
grep -E '^[A-Z_]*(SECRET|PASSWORD)[A-Z_]*=.+' .env | while IFS='=' read -r name value; do
  if grep -qF -- "$value" /tmp/area.log; then echo "LEAK $name"; else echo "ok   $name"; fi
done

# Google and GitHub tokens, and headers that carry a token
grep -cE 'ya29\.|gh[opusr]_[A-Za-z0-9]{20}|Bearer [A-Za-z0-9]' /tmp/area.log

rm /tmp/area.log
```

Expected: `ok` for each variable, then `0`.

To prove that the search works, plant a fake leak and run it again. The last number becomes `1`:

```bash
docker compose exec server sh -c 'echo "Bearer abcdef" > /proc/1/fd/1'
```

| Date | Commit | Workflow | Result |
| --- | --- | --- | --- |
| 2026-12-30 | `e164df6` | GitHub issue opened, then its reactions | every variable `ok`, `0` token found |

## Limits

- gitleaks finds known formats and random-looking values. A weak password written in a sentence can escape it.
- The hook only runs where lefthook is installed. The CI scans again, but once the commit is already on GitHub: the secret must then be revoked.
- `docker inspect` shows the environment of a container: whoever controls Docker on the machine reads the secrets.
- `DJANGO_SECRET_KEY` also protects the tokens of the users in the database: losing it makes them unreadable.
