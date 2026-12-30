# AREA: health checks

`GET /api/health` tells which dependency is failing (SYS-HEALTH). It is public and answers in JSON, within one second, even when a dependency does not answer.

## How a check runs

```mermaid
sequenceDiagram
    participant C as Caller
    participant S as Server (health/checks.py)
    participant D as Dependencies
    C->>S: GET /api/health
    par one thread per dependency
        S->>D: database, SELECT 1
    and
        S->>D: Redis, PING
    and
        S->>D: worker, Celery ping
    and
        S->>D: scheduler, read the heartbeat in Redis
    and
        S->>D: Google and GitHub, HTTP request
    end
    Note over S: waits 0.8 second at most
    S-->>C: 200 or 503, one status per dependency
```

## What is checked

| Dependency | Check | Required |
| --- | --- | --- |
| `database` | `SELECT 1` on a new connection | yes |
| `redis` | `PING` | yes |
| `worker` | a Celery worker answers a ping | yes |
| `scheduler` (beat) | a heartbeat less than 30 seconds old is in Redis | yes |
| `google`, `github` | the provider answers an HTTP request with a status below 500 | no |

The worker and beat are checked apart because both are needed to run the hooks: when beat stops, the worker still answers, but no hook starts any more.

Beat cannot be pinged. Every 10 seconds it queues the `heartbeat` task, and the worker that runs it writes a key in Redis that expires after 30 seconds. No key means that beat is stopped.

## The answer

```json
{
  "status": "error",
  "dependencies": {
    "database": {"status": "timeout", "required": true},
    "redis": {"status": "ok", "required": true},
    "worker": {"status": "ok", "required": true},
    "scheduler": {"status": "ok", "required": true},
    "google": {"status": "ok", "required": false},
    "github": {"status": "disabled", "required": false}
  }
}
```

| Global status | HTTP | Meaning |
| --- | --- | --- |
| `ok` | 200 | every configured dependency works |
| `degraded` | 200 | only a provider fails: password login and the other workflows still run |
| `error` | 503 | at least one required dependency fails |

| Status of a dependency | Meaning |
| --- | --- |
| `ok` | the check succeeded |
| `error` | the check failed |
| `timeout` | no answer after 0.8 second |
| `disabled` | provider without a client id |
| `unknown` | `scheduler` only: the worker does not answer either, so nothing can be said about beat |

## Choices

| Choice | Why |
| --- | --- |
| Checks in parallel, under one deadline | the waits do not add up, and the answer stays under one second |
| No authentication, no token read | reading a token queries the database, which may be the failing dependency |
| Only the class of an error is logged | its message can hold a host, a user or a connection string |
| The last success of a provider is kept 30 seconds | no outgoing request to Google and GitHub on every call |
| `connect_timeout` of 2 seconds on PostgreSQL | a thread left behind by a timeout ends soon |
| Docker does not use this endpoint for the `server` healthcheck | the worker and beat wait for a healthy `server`: the stack would never start |

## In Docker

The `health` container calls the endpoint every 5 seconds and writes the state of the stack in its logs when it changes, with a reminder every minute: `docker compose logs -f health`.

A service that crashes is restarted by Docker (`restart: unless-stopped`). A service that is frozen, or stopped with `docker compose stop`, is only reported.

## Try it

| Command | Expected |
| --- | --- |
| `docker compose stop db` | 503, `database` in `error` or `timeout` |
| `docker compose pause db` | 503, `database` in `timeout`, still under one second |
| `docker compose stop beat` | 503, `scheduler` in `error` after 30 seconds at most |
| `docker compose stop worker` | 503, `worker` in `error` |

```bash
curl -s -w '\n%{http_code} in %{time_total}s\n' localhost:8000/api/health
```

Repair with `docker compose start <service>`, or `unpause` after a `pause`.

## Limits

- A stopped beat is seen after up to 30 seconds, a provider that fails after up to 30 seconds.
- A provider in `ok` is reachable. It does not prove that our client id and secret are valid.
- If the server itself is stopped, nothing answers: the `health` container then writes `SERVER NOT ANSWERING`.

Code: `app/server/health/`. Tests: `health/tests.py`.
