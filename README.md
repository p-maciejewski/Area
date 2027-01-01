# AREA

Automation platform inspired by IFTTT and Zapier: when an **Action** is detected in a service (an issue is opened), **REActions** run on their own (comment, label, message). EPITECH project.

## Run with Docker

```bash
cp .env.example .env        # replace the placeholders
docker compose up --build
docker compose exec server python manage.py createsuperuser   # optional
```

| What | Address |
| --- | --- |
| Web client | http://localhost:4000 |
| API documentation (Swagger) | http://localhost:8000/api/docs |
| Administration | http://localhost:8000/admin/ |
| Mailpit, the emails sent in development | http://localhost:8025 |
| Android APK | http://localhost:4000/client.apk |

A new account must be confirmed with the link received by email: open it in Mailpit.

The first APK build takes 10 to 30 minutes. Skip it with `--scale mobile=0`. Install it with `adb install -r client.apk`. Google and GitHub on the emulator: [mobile README](app/mobile/README.md#expo-go-or-apk).

## Run for development

`npm start` runs the stack without the APK, `npm stop` stops it. `npm run web` and `npm run mobile` reload the clients at each change. Setup and commands: [CONTRIBUTING.md](.github/CONTRIBUTING.md).

## API

Described with OpenAPI at `/api/docs`. Endpoints, authentication and workflows: [server README](app/server/README.md).

## Structure

| Folder | Content |
| --- | --- |
| [app/server](app/server) | Django, Celery, PostgreSQL, Redis |
| [app/web](app/web) | React, Vite, Tailwind CSS |
| [app/mobile](app/mobile) | React Native, Expo |
| [app/shared](app/shared) | TypeScript code shared by both clients |
| [docs](docs) | architecture, ADRs, technology choices, plan, features |

## Contributing

[CONTRIBUTING.md](.github/CONTRIBUTING.md) (setup, Git rules), [HOWTOCONTRIBUTE.md](HOWTOCONTRIBUTE.md) (add a service or a node), [SECURITY.md](.github/SECURITY.md).

## Team

| Member | Role |
| --- | --- |
| PA | workflow engine, server core |
| Pierre | authentication, services, hooks, infrastructure |
| Tristan | web client, builder |
| Florian | mobile client |

[MIT](LICENSE)
