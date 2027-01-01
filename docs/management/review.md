# AREA: plan review

What changed since the start of the project, why, and what it cost. The current plan is in [task.md](task.md), the progress of the features in [progress.md](../features/progress.md).

## Timeline

| Date | What was delivered |
| --- | --- |
| 2026-11-24 | repository, Git hooks, mirror to EPITECH |
| 2026-11-30 | **Plan**: technology choices with two proofs of concept, feature selection, task breakdown (PR #15, #17) |
| 2026-12-04 to 08 | skeleton of the server, web and mobile (M01), Docker Compose stack (M02), CI with lint, tests, build, secret and dependency scans (M03, M04, M06), OpenAPI (M16) |
| 2026-12-10 | user model, Google and GitHub login (M09, PR #92), service subscriptions with encrypted tokens (M10, PR #94) |
| 2026-12-11 to 14 | workflow model, validation and engine (M07, M11 to M13), first builder, APK built in Docker (M05), mobile login and workflows (M24), GitHub nodes, hooks (M14, PR #112) |
| 2026-12-14 | **MVP**: first ADRs, core architecture, review of the plan (PR #110, #117) |
| 2026-12-25 to 29 | shared secrets, email confirmation on the server, CodeQL, administration area finished on the server (PR #121, #122, #126, #132) |
| 2026-12-30 | health checks (PR #133, #134), account settings on the server (PR #135) |
| 2026-12-31 | personal data: export, deletion, retention (PR #140); faster APK build, vulnerable dependencies updated (PR #139) |
| 2027-01-01 | mobile client: home, settings, services, account, English and French (PR #141) |

## Changes of the plan

| Date | Change | Why | Cost |
| --- | --- | --- | --- |
| 2026-12-01 | plan documents shortened (PR #73) | keep only what the subject requires in each one | documents rewritten one day after the Plan |
| 2026-12-10 | own OAuth2 flow instead of django-allauth, see [ADR 0001](../adr/0001-server-framework.md) | subscriptions need tokens encrypted, refreshed under a lock and bound to the user | our own security code to test and maintain |
| 2026-12-14 | Hooks (M14) in W4, not W3 | they need the engine and the GitHub trigger, merged just before (PR #109, then #112) | demo rehearsed late |
| 2026-12-14 | Spotify replaced by Teams, Google Calendar added | the subject values real use cases; Spotify had no role in our workflows | Teams needs a Microsoft Entra app; six services instead of five |
| 2026-12-14 | hand-written shared types instead of generated ones | TODO (Tristan) | types can drift from OpenAPI |
| 2026-12-14 | M08 confirmation, M17 and i18n postponed after the MVP | TODO (team) | three tasks added to W5 and W6 |
| 2026-12-26 | development secrets shared with Infisical (PR #121) | each member needs the same OAuth client secrets, which cannot be in Git | one more tool to install; the project still starts without it |
| 2026-12-29 | proofs of concept removed (PR #123) | the choice is made and recorded in the ADRs | none, they stay in the `v1` tag |
| 2026-12-29 | ENG-ADMIN (F09) recorded under Pierre instead of Tristan | Pierre did the work; the plan still named Tristan | five features for one member |
| 2026-12-30 | server scripts only run in Docker (PR #135) | the same environment for everyone, without Python or PostgreSQL to install | the tests need a new image after each change |

The selection of features did not change: 7 features, 11 points.

## State at the MVP (2026-12-14)

**Done**: M01 to M07, M09 to M14, M16, M18, M21, M23 to M28.

| Task | State at the MVP | Moved to | Since then |
| --- | --- | --- | --- |
| M08 account confirmation | not started | W5 | done on the server on 2026-12-29 (PR #122) |
| M15 second OAuth2 service | Google subscription only, no nodes | W5 | to do |
| M17 health endpoint | not started | W5 | done on 2026-12-30 (PR #133) |
| M19, M20 generated types, i18n | hand-written types, English only | W6 | the server stores the language of the user (PR #135); the mobile client is in English and French (PR #141); web client and generated types to do |
| M22 builder | one reaction per branch | W6 | to do |

## Since the MVP

| Date | Change | Left to do |
| --- | --- | --- |
| 2026-12-26 | shared development secrets in Infisical (PR #121) | |
| 2026-12-29 | M08, server side: email confirmation (PR #122), with Mailpit in development | `/confirm-email` screen: a new account cannot be confirmed from the clients |
| 2026-12-29 | CodeQL analysis and minimal permissions of the CI (PR #126, #128) | |
| 2026-12-29 | vulnerable dependencies fixed: `node-forge` (PR #122), `minimatch` (PR #130) | |
| 2026-12-29 | F09, ENG-ADMIN, finished on the server (PR #132) | show disabled services in the clients |
| 2026-12-30 | M17 and F11, SYS-HEALTH: health endpoint, state of the stack in the Docker logs (PR #133, #134) | |
| 2026-12-30 | account settings, server side: preferences, username, password, email (PR #135) | settings screens of the web client |
| 2026-12-30 | F13, SYS-SECRETS: evidence in [secrets.md](../security/secrets.md) | |
| 2026-12-31 | F10, SEC-GDPR, server side: inventory, export, deletion with revocation, retention (PR #140) | export and deletion buttons in the web client |
| 2026-12-31 | APK: a change in our code only bundles the JavaScript again (PR #139) | |
| 2026-12-31 | vulnerable dependencies fixed: `js-yaml`, `minimatch`, `ws` (PR #139) | |
| 2027-01-01 | F04, mobile on par with the web client, plus the settings, the export and the deletion of the account (PR #141) | check Google and the export with the APK, then everything on a phone; automated tests |
| 2027-01-01 | return from Google and GitHub to the app through the web client, see [ADR 0006](../adr/0006-mobile-connection.md) (PR #141) | |
