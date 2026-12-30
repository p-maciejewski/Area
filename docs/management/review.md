# AREA: MVP review

## Updated plan

**Done**: M01 to M07, M09 to M14, M16, M18, M21, M23 to M28.

| Task | State | Moved to |
| --- | --- | --- |
| M08 account confirmation | not started | W5 |
| M15 second OAuth2 service | Google subscription only, no nodes | W5 |
| M17 health endpoint | not started | W5 |
| M19, M20 generated types, i18n | hand-written types, English only | W6 |
| M22 builder | one reaction per branch | W6 |

## Changes

| Change | Why | Cost |
| --- | --- | --- |
| Hooks (M14) in W4, not W3 | they need the engine and the GitHub trigger, merged just before (PR #109, then #112) | demo rehearsed late |
| Spotify replaced by Teams, Google Calendar added | the subject values real use cases; Spotify had no role in our workflows | Teams needs a Microsoft Entra app |
| Hand-written shared types | TODO (Tristan) | types can drift from OpenAPI |
| M08, M17, i18n postponed | TODO (team) | three tasks added to W5 and W6 |

## Since the MVP

| Date | Change | Left to do |
| --- | --- | --- |
| 2026-12-26 | shared development secrets in Infisical | |
| 2026-12-29 | M08, server side: email confirmation (PR #122), with Mailpit in development | web and mobile screens |
| 2026-12-29 | proofs of concept removed (PR #123), kept in the `v1` tag | |
| 2026-12-29 | F09, ENG-ADMIN: moved from Tristan to Pierre, finished on the server | show disabled services in the clients |
| 2026-12-30 | M17 and F11, SYS-HEALTH: health endpoint, state of the stack in the Docker logs (PR #133) | |

Feature selection: unchanged. Progress: [progress.md](../features/progress.md).
