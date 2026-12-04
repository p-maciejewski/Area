# POC 2: Angular + Ionic + Spring Boot + MongoDB (rejected alternative)

| Part | Technology | Folder |
| --- | --- | --- |
| Web client | Angular 22 | `web/` |
| Mobile client | Ionic 9 + Capacitor 8 (Angular in a WebView) | `mobile/` |
| Server | Spring Boot 3.5 + Spring Data MongoDB + springdoc-openapi | `server/` |
| Database | MongoDB 7 | `db/` |

All commands below are run from this folder.

## 1. Start everything with Docker

```bash
cp .env.example .env
docker compose up --build
```

| Service | What it does | Address |
| --- | --- | --- |
| `db` | MongoDB | localhost:27017 (this machine only) |
| `server` | API | http://localhost:8000 (Swagger: http://localhost:8000/api/docs) |
| `mobile` | builds the Android APK, copies it to the `apk` volume, then stops | |
| `web` | web client served by nginx, starts once the APK is ready | http://localhost:4000 |
| APK | installable Android application | http://localhost:4000/client.apk |

The first build is long (10 to 30 minutes) and needs several GB of disk space: the `mobile` image downloads the Android SDK and Gradle, and the `server` image downloads the Maven dependencies. Later builds reuse the Docker cache.
To start without building the APK: `docker compose up --build --no-deps db server web`.

Check the whole API flow from the `poc` folder: `node shared/check_api.mjs http://localhost:8000`.

## 2. Server tests

Java 21, Maven and Docker are required (the tests start a real MongoDB with Testcontainers):

```bash
cd server
mvn test
```

Expected: 3 tests pass.

| Test | What it proves |
| --- | --- |
| `registerLoginAndErrors` | registration, duplicate username, wrong password (401), short password (400) |
| `workflowsLifecycle` | authentication required, create, list, disable, 404 for another user's workflow |
| `openApiMatchesSharedContract` | the generated OpenAPI description matches `shared/openapi.yaml` |

## 3. MongoDB checks

With the Compose stack running:

```bash
docker compose exec -T db mongosh --quiet area_poc < db/check_mongo.js
```

It checks, on a separate `area_poc` database:

1. a whole workflow (1 trigger, 1 condition, 4 reactions) stored and read as one document;
2. a query on a nested node parameter served by an index;
3. a unique index on `(workflowId, eventId)` rejecting the same event twice;
4. a workflow referencing a user that does not exist is accepted: MongoDB does not enforce references.

## 4. Web client in development mode

```bash
cd web
npm ci
npm start                   # http://localhost:4000
```

Stop the `web` container first: both use port 4000. The server address is set in `src/app/api.service.ts` (`http://localhost:8000`).

## 5. Mobile client in development mode

```bash
cd mobile
npm ci
npm start                   # preview in the browser on http://localhost:4000
```

On the Android emulator (Android Studio required):

```bash
npx ng build
npx cap sync android
npx cap run android
```

Notes for the comparison:

- The app runs inside a WebView: the screens are web pages styled by Ionic.
- `CapacitorHttp` is enabled so that `fetch()` uses the native HTTP stack, which avoids CORS and mixed-content blocking. `android:usesCleartextTraffic="true"` allows plain HTTP to the local server.
- The token is stored with `@capacitor/preferences`, which is **not encrypted**. An encrypted store needs a community plugin, whereas Expo offers one backed by the Android Keystore.
