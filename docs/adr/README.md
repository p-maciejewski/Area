# Architecture decision records

One file per decision that is costly to change later. Each record gives its date, its status, why it deserves a record, the context, the real options with what the product would look like under each, the decision, its consequences and the evidence.

A decision that changes gets a new record; the old one takes the status `superseded by ADR NNNN`.

| ADR | Decision | Status |
| --- | --- | --- |
| [0001](0001-server-framework.md) | Server: Django + Django REST Framework, Celery + Redis | accepted, revised |
| [0002](0002-persistence.md) | Persistence: PostgreSQL, workflow nodes and links as rows | accepted |
| [0003](0003-client-frameworks.md) | Clients: React (web) + React Native with Expo (mobile) | accepted |
| [0004](0004-workflow-failure-and-delivery.md) | Workflow engine: stop at the first failure, each event at most once | accepted |
| [0005](0005-administration-area.md) | Administration area: Django admin, restricted | accepted |
| [0006](0006-mobile-connection.md) | Mobile client: provider code forwarded by the web client, data loaded when a screen opens | proposed |
