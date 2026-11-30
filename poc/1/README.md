# POC 1: React + Expo + Django + PostgreSQL (selected stack)

| Part | Technology | Folder |
| --- | --- | --- |
| Web client | React 19 + Vite | `web/` |
| Mobile client | React Native with Expo | `mobile/` |
| Server | Django + Django REST Framework + drf-spectacular | `server/` |
| Hooks | Celery + Redis | `server/workflows/tasks.py` |
| External login | django-allauth (Google OIDC with PKCE) | `server/config/settings.py` |
| Database | PostgreSQL 16 | `db/` |

All commands below are run from this folder.

## 1. Start everything with Docker

```bash
cp .env.example .env        # then replace the placeholders
docker compose up --build
```

| Service | What it does | Address |
| --- | --- | --- |
| `db` | PostgreSQL | localhost:5432 |
| `server` and `worker` | API and Celery worker (Redis in `redis`) | http://localhost:8000 (Swagger: http://localhost:8000/api/docs) |
| `mobile` | builds the Android APK, copies it to the `apk` volume, then stops | |
| `web` | web client served by nginx, starts once the APK is ready | http://localhost:4000 |
| APK | installable Android application | http://localhost:4000/client.apk |

The first build is long (10 to 30 minutes) and needs several GB of disk space: the `mobile` image downloads the Android SDK and Gradle. Later builds reuse the Docker cache.
To start without building the APK: `docker compose up --build --no-deps db redis server worker web`.

Check the whole API flow from the `poc` folder: `node shared/check_api.mjs http://localhost:8000`.

## 2. Server tests

The tests run on PostgreSQL. With the Compose stack running:

```bash
cd server
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
POSTGRES_DB=area POSTGRES_USER=area POSTGRES_PASSWORD=<your password> python manage.py test
```

Expected: 10 tests pass.

| Test | What it proves |
| --- | --- |
| `WorkflowAPITests` (4) | registration, login, workflows, authentication required |
| `BearerTokenAndErrorFormatTests` (2) | `Bearer` token accepted, errors returned as `{"detail": ...}` |
| `HookDeduplicationTests` (1) | the same hook event processed twice creates one execution |
| `OidcLoginTests` (2) | Google login redirect with `state` and PKCE (`S256`); a forged callback logs nobody in |
| `OpenApiContractTests` (1) | the generated OpenAPI description matches `shared/openapi.yaml` |

Without `POSTGRES_DB`, the server falls back to SQLite, which is enough to try it without Docker.

## 3. Hooks with a real Celery worker

```bash
cd server
POSTGRES_DB=area POSTGRES_USER=area POSTGRES_PASSWORD=<your password> ./run_hook_poc.sh
```

The script needs Redis on `localhost:6379`. Add `ports: ["6379:6379"]` to the `redis` service of `docker-compose.yml`, or run `docker run -d -p 6379:6379 redis:7`.
It queues the same event twice while no worker runs, then starts a worker. Expected: `processed_events=1 executions=1`.

## 4. PostgreSQL checks

```bash
docker compose exec db createdb -U area area_poc
docker compose exec db createdb -U area area_restore
DATABASE_URL=postgresql://area:<password>@localhost:5432/area_poc \
RESTORE_DATABASE_URL=postgresql://area:<password>@localhost:5432/area_restore \
bash db/run_poc.sh
```

The script needs `psql`, `pg_dump` and `pg_restore` (`sudo apt install postgresql-client`). It checks:

1. a workflow with 1 trigger, 1 condition and 4 reactions stored as rows;
2. a JSONB query on node parameters served by the GIN index;
3. two concurrent transactions inserting the same event: exactly one succeeds;
4. a `pg_dump` backup restored into an empty database with the same row counts.

It drops and recreates its own tables, which is why it uses the separate `area_poc` database.

## 5. Web client in development mode

```bash
cd web
npm ci
npm run dev                 # http://localhost:4000
```

The server address comes from `VITE_API_URL` (default `http://localhost:8000`).
For an accessibility audit, audit the production build, not the development server:

```bash
npm run build && npm run preview                      # http://localhost:4173
npx @axe-core/cli http://localhost:4173
npx lighthouse http://localhost:4173 --only-categories=accessibility --view
```

## 6. Mobile client in development mode

```bash
cd mobile
npm ci
npx expo start
```

- **On a phone**: install Expo Go and scan the QR code. Type your computer's LAN address in "Server address" and add it to `DJANGO_ALLOWED_HOSTS` in `.env`.
- **On the Android emulator**: press `a` in the Expo terminal. The default address `http://10.0.2.2:8000` points to your computer.
- **APK**: `npx expo prebuild --platform android && cd android && ./gradlew assembleRelease` (Android SDK required). The APK is in `android/app/build/outputs/apk/release/`.

The token is stored with `expo-secure-store`, backed by the Android Keystore. Creating workflows is not available on mobile, as required by the subject.
