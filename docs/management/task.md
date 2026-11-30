# AREA: task breakdown

## 1. Calendar

Weeks are counted from the start of the project. The subject sets the Plan one week after the start and the MVP four weeks after the start. The Final date is an assumption to be confirmed.

| Week     | Dates           | Milestone                         |
| -------- | --------------- | --------------------------------- |
| W1       | to be completed | **Plan** (end of W1)              |
| W2 to W4 | to be completed | **MVP** (end of W4)               |
| W5 to W8 | to be completed | **Final** (end of W8, assumption) |

## 2. Roles

| Member | Main role | Additional features |
| --- | --- | --- |
| PA | Workflow engine, server core | ENG-TEMPLATES (back-end), ENG-ADR |
| Pierre | Authentication, services, hooks, infrastructure (Docker Compose, CI) | SEC-GDPR, SYS-HEALTH, SEC-DEPS, SYS-SECRETS |
| Tristan | Web client, builder | ENG-TEMPLATES (web), ENG-ADMIN |
| Florian | Mobile client | none |

Every member also implements at least one service on the server, so the connectors are spread across the team.

## 3. Services (to be confirmed)

The subject requires at least **5 services**, at least **3 of them through OAuth2**, and at least **10 Actions + REActions** in total, counted on the less complete client.

| Service | Auth | Owner | Example Action | Example REAction |
| --- | --- | --- | --- | --- |
| GitHub | OAuth2 | PA | an issue is opened | comment on an issue |
| Google (Gmail) | OAuth2 | Pierre | an email is received | send an email |
| Spotify | OAuth2 | Tristan | a track is added to a playlist | add a track to a playlist |
| Discord | webhook / bot | Florian | a message is posted | send a message |
| Notion | OAuth2 | to be decided | a page is added to a database | create a page |

Target: 2 or 3 Actions and REActions per service, for 12 to 14 in total.

A **timer** (a date or time is reached) is provided as a built-in trigger of the engine, not as a service: it needs no account and is not counted in the number of services. It remains useful for tests and demonstrations.

## 4. How to read the tables

- **ID**: `M` = MVP, `F` = Final. Each task becomes one GitHub issue.
- **Owner**: the member responsible. "All" means each member does their own share.
- **Week**: when the task is scheduled.
- **Depends on**: tasks that must be finished first.

## 5. MVP milestone (W2 to W4)

The MVP must deliver a reproducibly deployable product, a workflow running end to end with a trigger, at least two reactions and one condition, a served OpenAPI description covering the MVP endpoints, automated lint, tests and build on every contribution, a first technical documentation, an updated plan, and observable progress on at least a third of the feature points (at least 4 of 11).

### Infrastructure

| ID | Task | Owner | Week | Depends on |
| --- | --- | --- | --- | --- |
| M01 | Create the monorepo skeleton: `server/`, `web/`, `mobile/`, `shared/` | Pierre | W2 | |
| M02 | Docker Compose stack: PostgreSQL, Redis, server, Celery worker, web client | Pierre | W2 | M01 |
| M03 | CI on every pull request: lint, tests and build for the server and both clients, failure visible on the pull request | Pierre | W2 | M01 |
| M04 | `.env.example` and environment-based configuration for every service (SYS-SECRETS) | Pierre | W2 | M02 |
| M05 | Build the Android APK inside Docker Compose | Florian | W3 | M02, M23 |
| M06 | Dependency scanning in the CI with a blocking severity threshold (SEC-DEPS) | Pierre | W3 | M03 |

### Server

| ID | Task | Owner | Week | Depends on |
| --- | --- | --- | --- | --- |
| M07 | Data model: users, external identities, subscriptions, workflows, nodes, edges, hook state, executions | PA | W2 | M01 |
| M08 | Local authentication: registration, account confirmation, login | Pierre | W2 | M07 |
| M09 | OIDC login with an external identity provider | Pierre | W3 | M08 |
| M10 | OAuth2 service subscription: authorization flow, token storage and refresh | Pierre | W3 | M08 |
| M11 | Node type registry and service discovery endpoint (`about.json`) | PA | W2 | M07 |
| M12 | Workflow validation at save time: structure and key path references | PA | W3 | M07, M11 |
| M13 | Execution engine: linear chain, condition with two branches, data substitution, missing value policy | PA | W3 | M12 |
| M14 | Hook scheduler with Celery Beat and event deduplication | Pierre | W3 | M02, M07 |
| M15 | First services for the MVP workflow: the Actions and REActions of 2 OAuth2 services, plus the built-in timer trigger | PA, Pierre | W3 to W4 | M10, M11 |
| M16 | OpenAPI description served with drf-spectacular, covering every MVP endpoint and its error responses | PA | W2 to W4 | M08 |
| M17 | Health endpoint reporting the database, Redis, the worker and the identity provider (SYS-HEALTH) | Pierre | W4 | M02 |
| M18 | Administration area with Django admin, restricted to staff, token fields excluded (ENG-ADMIN) | Tristan | W4 | M07 |

### Web client

| ID | Task | Owner | Week | Depends on |
| --- | --- | --- | --- | --- |
| M19 | Shared package: API client and types generated from the OpenAPI description, i18n files (EN, FR) | Tristan | W2 | M16 |
| M20 | Authentication screens: registration, login, OIDC login, in two languages | Tristan | W3 | M08, M19 |
| M21 | Services screen: list the catalogue and subscribe through OAuth2 | Tristan | W3 | M10, M11 |
| M22 | Builder, first version: trigger, reactions, condition, key mapping | Tristan | W4 | M12, M21 |

### Mobile client

| ID | Task | Owner | Week | Depends on |
| --- | --- | --- | --- | --- |
| M23 | Mobile app skeleton with a configurable server address | Florian | W2 | M19 |
| M24 | Mobile login, workflow list, enable and disable a workflow | Florian | W4 | M08, M23 |

### Verification, documentation and plan

| ID | Task | Owner | Week | Depends on |
| --- | --- | --- | --- | --- |
| M25 | Tests of important behaviours: workflow validation, execution, condition, event deduplication | PA, Pierre | W3 to W4 | M12, M13, M14 |
| M26 | End-to-end workflow demonstration: one trigger, two reactions, one condition | All | W4 | M13, M14, M15, M22 |
| M27 | First technical documentation of the core architecture | PA | W4 | M13 |
| M28 | First ADRs: front-end, back-end, persistence, workflow engine (ENG-ADR) | PA | W4 | M13 |
| M29 | Update this plan and write the analysis of meaningful changes | All | W4 | |
| M30 | Decide whether to revise the selection of additional features (last opportunity) | All | W4 | M29 |

## 6. Final milestone (W5 to W8)

The Final milestone must deliver the complete product with every selected feature, the documentation that lets someone else take it over, the accessibility audit report, the final planning artifacts, the post-mortem, and a presentation with a live demonstration.

### Product

| ID | Task | Owner | Week | Depends on |
| --- | --- | --- | --- | --- |
| F01 | Remaining services up to at least 5 (3 with OAuth2) and at least 10 Actions + REActions, one service per member | All | W5 to W6 | M15 |
| F02 | Meaningful workflow with at least 4 reaction nodes, demonstrated end to end | PA | W6 | F01 |
| F03 | Mobile execution history: what each workflow did | Florian | W5 | M24 |
| F04 | Mobile client on par with the web client for everything except the builder | Florian | W6 | F01, F03 |
| F05 | Builder, final version: every service, clear errors, responsive layout | Tristan | W5 to W6 | M22, F01 |
| F06 | i18n complete on both clients, from registration to the creation of an AREA | Tristan, Florian | W6 | F04, F05 |

### Additional features

| ID | Task | Owner | Week | Depends on |
| --- | --- | --- | --- | --- |
| F07 | ENG-TEMPLATES back-end: export format, HMAC signature, validation, atomic import, versioning policy | PA | W5 to W6 | M12 |
| F08 | ENG-TEMPLATES web: export, import and binding to the user's own subscriptions | Tristan | W6 | F07 |
| F09 | ENG-ADMIN: disabled services stop their hooks, disabled users refused on every login path, audit of admin actions | Tristan | W5 | M18, M14 |
| F10 | SEC-GDPR: data inventory, export from the web client, deletion with token revocation, retention task, backup policy | Pierre | W5 to W7 | M10, M13 |
| F11 | SYS-HEALTH: checks bounded to one second, failing status, no secret or stack trace exposed | Pierre | W5 | M17 |
| F12 | SEC-DEPS: accepted findings document, Dependabot alerts | Pierre | W6 | M06 |
| F13 | SYS-SECRETS: full-history scan proof, fresh clone test, no secret in the logs of a full AREA run | Pierre | W7 | M04, F02 |
| F14 | Security evidence sheets for SEC-GDPR and SEC-DEPS, following the provided template | Pierre | W7 | F10, F12 |
| F15 | ADRs updated, superseded decisions linked to their replacement (ENG-ADR) | PA | W7 | M28 |

### Verification and delivery

| ID | Task | Owner | Week | Depends on |
| --- | --- | --- | --- | --- |
| F16 | Tests proving that the OpenAPI description matches the implementation | PA | W6 | M16 |
| F17 | Unit and functional tests covering important success and failure paths | All | W5 to W7 | M25 |
| F18 | Automated deployment without manual steps | Pierre | W6 | M03 |
| F19 | WCAG AA fixes and accessibility audit report for both clients (tools, screens, fixes, what is left and why) | Tristan, Florian | W7 | F05, F04 |

### Documentation and defense

| ID | Task | Owner | Week | Depends on |
| --- | --- | --- | --- | --- |
| F20 | `README.md`: setup, operation, public API, build commands and resulting endpoints and artifacts | Pierre | W7 | F18 |
| F21 | `HOWTOCONTRIBUTE.md`: how to add Services, Actions, REActions and workflow nodes | PA | W7 | F01 |
| F22 | Technical documentation: workflow model and failure semantics, persistence model, where each feature criterion can be observed | PA, All | W7 | F07 to F15 |
| F23 | Final planning artifacts reflecting what actually happened | All | W8 | |
| F24 | Post-mortem: successes, failures, changes, evidence that changed our mind, lessons from failed experiments | All | W8 | F23 |
| F25 | Presentation with live demonstration, plus a fallback recording for demos relying on third parties | All | W8 | F02, F22 |
| F26 | Individual defense: each member prepares the architecture decision they contributed to | All | W8 | |

## 7. Critical path

The longest chain of dependencies decides whether the MVP is on time:

M01 (skeleton) → M07 (data model) → M11 (registry) → M12 (validation) → M13 (engine) → M26 (end-to-end demo)

Any delay on these tasks delays the MVP. They are owned by PA, so the other members should avoid blocking him (for example by agreeing early on the data model and the OpenAPI contract).

## 8. Updates

This breakdown is revised at the MVP milestone. Every meaningful change is recorded with its reason and its cost, as the subject requires.
