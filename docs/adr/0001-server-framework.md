# ADR 0001: server framework

- **Date**: 2026-12-14 (choice made at the Plan milestone)
- **Status**: accepted, revised on 2026-12-10 (see "Revision")
- **Author**: PA

## Why it deserves a record

All the business logic lives on the server: API, login, service access, workflows and hooks. Changing the framework later means rewriting all of it.

## Context

The server must describe its API with OpenAPI, support local and OIDC login, keep OAuth2 tokens to act for users, validate and run workflows, and run hooks with no client open. The comparison and its scores are in `docs/tech/back.md`.

## Options

| Option | What the product would look like |
| --- | --- |
| **A. Django + Django REST Framework, Celery + Redis** | Python server; models, migrations and admin from Django; OpenAPI generated from the serializers; hooks in a Celery worker. |
| B. NestJS | TypeScript on the server as on the clients; we would assemble an ORM, the authentication and a job queue ourselves. |
| C. Spring Boot | Java server with Spring Security; much more configuration, and nobody in the team knows it. |

B is rejected for this project because it needs more parts assembled for the same result. C is rejected because nobody knows it and it is heavier to configure; it was still built in `poc/2/server` against the same API.

## Decision

Django 6 + Django REST Framework, drf-spectacular for the OpenAPI description, Celery with Redis for hooks.

## Consequences

- Two languages in the project: Python on the server, TypeScript on the clients. The shared package `app/shared` holds the client types.
- Two more containers: Redis and the worker.
- Security defaults from Django: hashed passwords, parameterized queries, CSRF protection.

## Revision (2026-12-10)

The Plan expected django-allauth for OIDC and OAuth2. The login (`accounts/oauth.py`) and the service subscriptions (`services/oauth.py`) use a small flow of our own instead. Subscriptions need tokens encrypted at rest, refreshed under a database lock and bound to the logged-in user, which the tokens stored by django-allauth do not give; the login reuses the same flow rather than adding django-allauth for it alone.

## Evidence

- `poc/1/server`: 10/10 tests on PostgreSQL, OpenAPI contract test, OIDC login with PKCE, a duplicated event processed once by the Celery worker.
- `app/server`: the CI runs the linter, the tests on PostgreSQL and `spectacular --validate` on every pull request.

The proofs of concept in `poc/` were removed after the MVP. They remain available in the [`v1` tag](https://github.com/p-maciejewski/Area/tree/v1/poc).
