# AREA

Automation platform inspired by IFTTT and Zapier. Users connect their services and create workflows: when an **Action** is detected (an issue is opened), one or more **REActions** run on their own (send a message). EPITECH project.

> **Status: skeleton.** The server, the clients and the Docker stack are in place. No AREA feature is implemented yet.

## Run with Docker

```bash
cp .env.example .env        # then replace the placeholders
docker compose up --build
```

| What | Address |
| --- | --- |
| Web client | http://localhost:4000 |
| Server administration | http://localhost:8000/admin/ |

Create an administrator while the stack runs:

```bash
docker compose exec server python manage.py createsuperuser
```

Stop with `docker compose down`. The Android APK is not built by Docker yet.

## Run for development

The setup is explained in [CONTRIBUTING.md](.github/CONTRIBUTING.md). Then:

```bash
npm run dev                 # server on port 8000, web client on port 4000
npm run mobile              # mobile client, in a second terminal
```

## API

There is no API route yet. The contract tried in the proofs of concept is in [openapi.yaml](poc/shared/openapi.yaml).

## Project structure

| Folder | Content |
| --- | --- |
| [app/server](app/server) | server and background worker: Django, Celery, PostgreSQL, Redis |
| [app/web](app/web) | web client: React, Vite, Tailwind CSS |
| [app/mobile](app/mobile) | Android client: React Native, Expo |
| [app/shared](app/shared) | TypeScript code shared by both clients |
| [docs/tech](docs/tech) | technology choices |
| [docs/features](docs/features) | selected additional features |
| [docs/architecture](docs/architecture) | architecture questions |
| [docs/management](docs/management) | method and task breakdown |
| [poc](poc) | proofs of concept used to choose the stack |

## Contributing

- [CONTRIBUTING.md](.github/CONTRIBUTING.md): setup, branches, commits and pull requests
- [HOWTOCONTRIBUTE.md](.github/HOWTOCONTRIBUTE.md): add a Service, an Action, a REAction or a workflow node
- [SECURITY.md](.github/SECURITY.md): report a vulnerability

## Team

| Member | Main role |
| --- | --- |
| PA | workflow engine, server core |
| Pierre | authentication, services, hooks, infrastructure |
| Tristan | web client, builder |
| Florian | mobile client |

## License

[MIT](LICENSE)