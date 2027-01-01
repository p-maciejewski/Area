# AREA: core architecture

State on 2027-01-01. The decisions behind it are in [`docs/adr/`](../adr/README.md).

## Components

```mermaid
flowchart LR
    web["Web client<br/>React, port 4000"]
    mobile["Mobile client<br/>React Native, Android APK"]
    server["Server<br/>Django + DRF, gunicorn, port 8000"]
    worker["Worker<br/>Celery: hooks and workflow runs"]
    beat["Celery Beat<br/>schedules the hooks"]
    db[("PostgreSQL")]
    redis[("Redis<br/>task queue")]
    services["GitHub, Google APIs"]
    mail["SMTP server<br/>Mailpit in development"]
    health["Health monitor<br/>logs the state of the stack"]

    web -- "HTTPS, JSON, Bearer token" --> server
    mobile -- "HTTPS, JSON, Bearer token" --> server
    server --> db
    server -- "OAuth2: subscribe, refresh, revoke" --> services
    server -- "confirmation emails" --> mail
    server -- "health check, ping of the worker" --> redis
    health -- "GET /api/health" --> server
    beat --> redis
    redis --> worker
    worker --> db
    worker -- "poll Actions, run REActions" --> services
```

Every container is declared in `docker-compose.yml`. The clients only talk to the server, through the API described in OpenAPI (`/api/schema`, Swagger UI on `/api/docs`); all business rules live on the server. One exception: Google and GitHub return to the mobile app through a page of the web client, see [mobile.md](mobile.md).

| Part | Where | Role |
| --- | --- | --- |
| `accounts` | `app/server/accounts` | local login with email confirmation, Google (OIDC) and GitHub login, API tokens |
| `services` | `app/server/services` | OAuth2 subscriptions with encrypted tokens; Actions and REActions of each service in `services/nodes/` |
| `workflows` | `app/server/workflows` | node type registry, workflow API and validation, execution engine, history, `about.json` |
| `health` | `app/server/health` | status of each dependency on `/api/health`, see [Health checks](#health-checks) |
| hooks | `app/server/workflows/tasks.py`, then `engine.py` (`handle_event`) | detect events with no client open, run each event once |

## A workflow run

```mermaid
sequenceDiagram
    participant Beat as Celery Beat
    participant Worker
    participant Service as GitHub
    participant DB as PostgreSQL
    Beat->>Worker: check the hooks of runnable workflows
    Worker->>DB: read HookState (what was already seen)
    Worker->>Service: poll the trigger (new issues)
    Worker->>DB: save the new HookState
    loop each new event
        Worker->>DB: insert ProcessedEvent (unique: a duplicate stops here)
        Worker->>DB: create Execution
        loop each node along the links
            Worker->>Service: run the node with its parameters, references replaced
            Worker->>DB: save the ExecutionStep (inputs, outputs, status, error)
        end
        Worker->>DB: Execution succeeded or failed
    end
```

The workflow model, the checks made when a workflow is saved, the substitution of `{{ node.key }}`, the missing value rule and the failure rule are described in the [server README, section "Workflows"](../../app/server/README.md#workflows). Why the engine stops at the first failure and runs each event at most once: [ADR 0004](../adr/0004-workflow-failure-and-delivery.md).

## Health checks

`GET /api/health` checks the database, Redis, the worker, beat, Google and GitHub in parallel, and answers within one second.

- A required dependency that fails (database, Redis, worker, beat) gives a 503 and is named in the answer.
- A failing provider only gives `degraded`, with a 200: the rest of the product still works.
- Beat proves that it runs with a heartbeat: a task sent every 10 seconds, that the worker writes in Redis.

Each check, the choices and the limits: [health.md](health.md).

## Life of the personal data

| Step | What happens | Where |
| --- | --- | --- |
| Export | `GET /api/auth/export` returns everything held about the user in one JSON file, without the password and the tokens | `accounts/export.py` |
| Retention | beat deletes every hour the runs older than 30 days, the accounts never confirmed and the expired attempts | `accounts/tasks.py` |
| Deletion | the tokens are revoked at the services, the audit is anonymized, then the user and everything they own are deleted | `accounts/deletion.py` |

The API and the admin delete an account through the same function, so neither can forget a step. Inventory and periods: [personal-data.md](../security/personal-data.md).

## Persistence model

```mermaid
erDiagram
    User ||--o{ ExternalIdentity : "logs in with"
    User ||--o{ OAuthState : "starts"
    User ||--o{ ServiceSubscription : "subscribes"
    User ||--o{ Workflow : owns
    Workflow ||--o{ Node : contains
    Node ||--o{ Edge : "source of"
    Node ||--o| Edge : "target of"
    Workflow ||--o| HookState : "remembers"
    Workflow ||--o{ ProcessedEvent : "has seen"
    Workflow ||--o{ Execution : "ran"
    Execution ||--o{ ExecutionStep : "made of"
    Node |o--o{ ExecutionStep : "ran as"

    User {
        string email UK "case-insensitive"
        bool email_verified
        string theme "light, dark or system"
        string text_size "small, medium or large"
        string language "en or fr"
    }
    ExternalIdentity {
        string provider
        string subject "unique together"
    }
    OAuthState {
        string state UK "single use, 10 minutes"
    }
    Service {
        string name UK "switch of a service, no foreign key"
        bool enabled
    }
    ServiceSubscription {
        string service
        string access_token "encrypted"
        string refresh_token "encrypted"
        datetime expires_at
    }
    Workflow {
        string name
        bool enabled
    }
    Node {
        string name "unique per workflow"
        string kind "trigger, condition, reaction"
        string service
        string action
        json parameters
    }
    Edge {
        string branch "empty, true or false; unique per source"
    }
    HookState {
        json data
        datetime checked_at
    }
    ProcessedEvent {
        string event_id "unique per workflow"
    }
    Execution {
        string status "running, succeeded, failed"
        datetime started_at
        datetime finished_at
    }
    ExecutionStep {
        int position
        string node_name
        string status
        json inputs
        json outputs
        string error
    }
```

| Rule | Where it is enforced |
| --- | --- |
| No maximum of reactions | nodes and links are rows |
| Branches never merge | a node is the target of one link at most (unique constraint) |
| One link per branch of a node | unique (source, branch) |
| An event runs a workflow once | unique (workflow, event id) on `ProcessedEvent`, inserted before the run |
| Tokens unreadable in the database | `EncryptedTextField` (Fernet, key derived from the secret key) |
| A disabled user, service or workflow runs nothing | `runnable_workflows()` in `workflows/tasks.py`, see [ADR 0005](../adr/0005-administration-area.md) |
| History kept when a node is deleted | `ExecutionStep` keeps the node name, its node link becomes empty |
| Everything of a user deleted with the account | foreign keys with `CASCADE` |

The OAuth2 tokens are only read by `services/oauth.py`, never returned by the API nor shown in the admin.
