# AREA: proofs of concept

Two complete stacks implement the **same mini application**, so they can be compared on equal terms:
registration, login, list of workflows, creation of a workflow (web only) and enabling or disabling a workflow (web and mobile), in English and French.

| POC | Web client | Mobile client | Server | Database | Status |
| --- | --- | --- | --- | --- | --- |
| [1](1/) | React | React Native (Expo) | Django + DRF | PostgreSQL | **selected stack** |
| [2](2/) | Angular | Ionic + Capacitor | Spring Boot | MongoDB | rejected alternative |

Each technology selection document compares more options than these two stacks. The options without a POC (React Native Web, Flutter, NestJS, MySQL, SQLite) are compared on paper, and the documents say so.

The results of the comparison are in [RESULTS.md](RESULTS.md).

## Start a POC

From this folder, with the scripts of `package.json` (Docker required):

| Script | What it does |
| --- | --- |
| `npm run start1` / `npm run start2` | creates `.env` from `.env.example`. **Overwrites an existing `.env`**: run it once, then edit `.env` |
| `npm run run1` / `npm run run2` | starts the whole POC: database, server, web client and APK build |
| `npm run admin1` | creates a Django administrator for POC 1, while it runs (log in on http://localhost:8000/admin) |

Without npm, from the POC folder:

```bash
cd 1                                 # or 2
cp .env.example .env                 # then replace the placeholders
docker compose up --build
```

This starts the database, the server, the web client on http://localhost:4000, and builds the Android APK, downloadable on http://localhost:4000/client.apk.
Run one POC at a time: both use ports 4000 (web) and 8000 (server). Stop a POC with `Ctrl+C`, then `docker compose -f 1/docker-compose.yml down` (or `2/...`).

## Shared contract

Both servers implement [`shared/openapi.yaml`](shared/openapi.yaml):

| Method | Path | Success | Errors |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | 201 `{id, username, token}` | 400 |
| POST | `/api/auth/login` | 200 `{token}` | 400, 401 |
| GET | `/api/workflows` | 200 list of `{id, name, enabled, created_at}` | 401 |
| POST | `/api/workflows` | 201 workflow | 400, 401 |
| PATCH | `/api/workflows/{id}/enabled` | 200 `{id, enabled}` | 400, 401, 404 |

- Authentication: `Authorization: Bearer <token>`.
- Every error has the same shape: `{"detail": "..."}`.
- Each server has a test that fails when its generated OpenAPI description differs from the contract (routes, status codes, required response fields).

[`shared/check_api.mjs`](shared/check_api.mjs) runs the whole mini application flow (12 checks) against any running server:

```bash
node shared/check_api.mjs http://localhost:8000
```

## Requirements (Ubuntu)

| Tool | Needed for |
| --- | --- |
| Docker and Docker Compose | everything: databases, servers, web clients and APK builds |
| Node.js 22.12 or later | `check_api.mjs`, and the web and mobile clients in development mode |
| Python 3.12 or later | the Django server outside Docker |
| Java 21 and Maven | the Spring Boot tests outside Docker |
| Android Studio (SDK and emulator) | running the mobile clients on Android |

Each POC folder has a README with its exact commands.

## Ports

The two POCs use the same ports, so only one can run at a time:

| Part | Address |
| --- | --- |
| Server (API) | http://localhost:8000, Swagger on http://localhost:8000/api/docs |
| Web client | http://localhost:4000 |
| Android APK | http://localhost:4000/client.apk |

## Mobile clients and the server address

The mobile clients let the user type the server address, as required by the subject. The default value, `http://10.0.2.2:8000`, targets the Android emulator, where `10.0.2.2` is the host machine.

On a real phone, use your computer's address on the local network (for example `http://192.168.1.20:8000`).
