# POC results

> Date: 2026-11-30
> Environment of the first run: Ubuntu 24.04, Node.js 22.23, Python 3.13, PostgreSQL 16, Redis. No Docker, no Android SDK, and no access to Maven Central or MongoDB.

## 1. What was executed

| Check | POC 1 (React, Expo, Django, PostgreSQL) | POC 2 (Angular, Ionic, Spring Boot, MongoDB) |
| --- | --- | --- |
| Server tests | 10/10 pass, on PostgreSQL | to run: `mvn test` (needs Maven Central and Docker) |
| OpenAPI contract test | pass | to run (part of `mvn test`) |
| `check_api.mjs` (12 end-to-end checks) | 12/12 on PostgreSQL | to run on the Compose stack |
| Hooks with a real worker | pass (Celery + Redis): duplicate processed once, queued work kept while no worker runs | not implemented |
| External login (OIDC) | pass: redirect with `state` and PKCE `S256`, forged callback rejected | not implemented |
| Database checks | 4/4 pass: workflow as rows, JSONB + GIN index, concurrent deduplication, `pg_dump`/`pg_restore` | to run: `db/check_mongo.js` |
| Web client | production build OK | production build OK |
| Mobile client | type check OK, Android JavaScript bundle OK | production build OK, Android project generated |
| APK | to build with Docker Compose | to build with Docker Compose |
| Full Docker Compose stack | Compose file validated, not run (no Docker) | Compose file validated; first run found a missing dependency in `pom.xml` (fixed) |

## 2. Observations

### Clients

| Topic | POC 1: React + Expo | POC 2: Angular + Ionic |
| --- | --- | --- |
| Web production bundle | 224 kB JS (70 kB gzip) | 144 kB initial (43 kB gzip) |
| Code shared between web and mobile | same language; API client logic and translations copied, a shared package is possible | same language and Angular concepts |
| Mobile rendering | native components | web page inside a WebView |
| Token storage on the phone | `expo-secure-store`, Android Keystore | `@capacitor/preferences`, **not encrypted** |
| Plain HTTP to a local server | one option in `app.json` (`expo-build-properties`) | `CapacitorHttp` plugin plus a manifest change |
| Mobile bundle | 1.5 MB Hermes bytecode | 596 kB of web assets (over Angular's default 500 kB budget) |

### Servers

| Topic | Django + DRF | Spring Boot |
| --- | --- | --- |
| OpenAPI generation | drf-spectacular; one small extension needed to declare the `Bearer` scheme | springdoc; one setting needed to stop generic error responses being added to every route |
| Error format `{"detail"}` | custom exception handler | `@RestControllerAdvice` |
| Database layer | ORM and migrations built in | Spring Data MongoDB, no schema |
| Hooks in the background | Celery + Redis, tested | not done |
| OIDC with PKCE | one setting in django-allauth, tested | Spring Security OAuth2 Client to add |
| Tooling surprise | `packaging` missing from Celery's Redis transport, added to `requirements.txt` | a YAML library declared with a test scope removed it from the runtime jar: the server did not start until the declaration was removed |

### Databases

| Topic | PostgreSQL | MongoDB |
| --- | --- | --- |
| Workflow storage | rows per node and edge, JSONB parameters | one document per workflow, nodes nested |
| Event deduplication | unique constraint, proven with two concurrent transactions | unique index, script to run |
| Referential integrity | foreign keys | **none**: a workflow can reference a user that does not exist |
| Backup and restore | `pg_dump` / `pg_restore`, tested | `mongodump` / `mongorestore`, not tested |

## 3. Measurements still to take

| Measurement | POC 1 | POC 2 |
| --- | --- | --- |
| Lighthouse accessibility score, web (production build on port 4000) | | |
| axe issues by severity, web | | |
| Keyboard-only navigation of the main flow, web | | |
| TalkBack check of the main flow, mobile | | |
| APK size | | |
| First `docker compose up --build` duration | | |
| `check_api.mjs` on the Compose stack | | |
| Server tests | 10/10 | |
| Database checks | 4/4 | |

Note the machine, the tool versions and the viewport with each measurement.

## 4. Conclusion

The executed checks support the selected stack: POC 1 passed every check, including the hooks, the OIDC login and the four PostgreSQL checks, which are the riskiest parts of the project.
POC 2 is not rejected because it failed: it is rejected for this project on the criteria of the technology selection documents. The measurements above, once taken, complete the comparison.
