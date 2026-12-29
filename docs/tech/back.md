# AREA: back-end technology selection

The server holds all the business logic: API described with OpenAPI, local and OIDC login, OAuth2 access to services, workflow validation and execution, and hooks running with no client open.

## Options

- **A: Django + Django REST Framework** (Python): ORM, migrations and security built in; drf-spectacular for OpenAPI; django-allauth for OIDC and OAuth2; Celery for background jobs.
- **B: NestJS** (TypeScript): same language as the clients, but more parts to assemble (ORM, auth, job queue).
- **C: Spring Boot** (Java): very robust and secure, but verbose, heavy to configure, and unknown to the team.

## Comparison

Scores from 1 (poor) to 5 (excellent), weight in brackets. For team skills, 0 means nobody knows the technology.

| Criterion (weight) | A: Django | B: NestJS | C: Spring Boot |
| --- | --- | --- | --- |
| Security (3) | 5 | 4 | 5 |
| OpenAPI (3) | 4 | 4 | 4 |
| OIDC and OAuth2 (2) | 5 | 4 | 5 |
| Background jobs (2) | 4 | 5 | 4 |
| Productivity (2) | 5 | 4 | 3 |
| Team skills (2) | 3 | 3 | 0 |
| Testing (1) | 4 | 4 | 5 |
| Ecosystem (1) | 5 | 4 | 5 |
| **Weighted total** | **70** | **64** | **61** |

- **Security**: Django hashes passwords, blocks CSRF and uses a parameterized ORM by default. Spring Security is as strong but needs more configuration.
- **Team skills**: nobody knows Spring Boot, which offsets its strengths.

## Evidence

Options A and C were built in `poc/`, against the same OpenAPI contract. Option B is compared on paper.

| Option | Where | Result |
| --- | --- | --- |
| A: Django | `poc/1/server` | 10/10 tests on PostgreSQL; OpenAPI contract test passes; OIDC login with PKCE works and a forged callback is rejected; a Celery worker processes a duplicated event only once |
| C: Spring Boot | `poc/2/server` | same API implemented; first start failed on a Maven dependency issue (fixed); test results to record after `mvn test` |

## Decision

**Django + Django REST Framework**, with drf-spectacular for OpenAPI, django-allauth for OIDC and OAuth2, and **Celery + Redis** for hooks.

Accepted consequences: two languages in the project (Python and TypeScript, client types generated from the OpenAPI description), and two more containers (Redis and the worker).

The proofs of concept in `poc/` were removed after the MVP. They remain available in the [`v1` tag](https://github.com/p-maciejewski/Area/tree/v1/poc).
