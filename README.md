# AREA

Automation platform inspired by IFTTT and Zapier: connect your services (Google, GitHub, Discord, Spotify...) and create AREA (Action → REAction) and workflows that run automatically.
The product is made of a REST application server, a web client and an Android mobile client, deployed with Docker Compose. EPITECH project.

## Repository layout

```
.
├── app/
│   ├── server/     Application server (Django)
│   ├── web/        Web client (React + Vite)
│   ├── mobile/     Android client (Expo, React Native)
│   └── shared/     Code shared by web and mobile (package @area/shared)
├── docs/           Technical choices, architecture, management
├── poc/            Proofs of concept used to compare the stacks
├── .github/        Contributing guide, CI workflows
└── package.json    npm workspaces root (app/web, app/mobile, app/shared)
```

| Folder | Role | Default address |
| --- | --- | --- |
| `app/server/` | Business logic, REST API, hooks | http://localhost:8000 |
| `app/web/` | Browser client | http://localhost:5173 |
| `app/mobile/` | Android client | Metro bundler on port 8081 |
| `app/shared/` | Constants, types and helpers used by both clients | imported as `@area/shared` |

Clients only handle presentation and interaction; all business logic lives in `app/server/`. Clients never import code from the server, they talk to it over HTTP.

Code in `app/shared/` runs in both clients, so it must not depend on the browser (`window`, `document`) or on React Native modules.

## Quick start

Prerequisites: Python 3.12+, Node.js 20+ with npm, and the Expo Go app on an Android phone (or an Android emulator).

```bash
# Server
python3 -m venv app/server/.venv
source app/server/.venv/bin/activate
pip install -r app/server/requirements.txt
python app/server/manage.py runserver

# Clients: always install from the repository root
npm install
npm run dev --workspace app/web
npm run start --workspace app/mobile
```

For the mobile client, scan the QR code with Expo Go (same Wi-Fi as the computer) or press `a` to open the Android emulator.

See the [contributing guide](.github/CONTRIBUTING.md) for branches, commits, hooks and pull requests.

## Documentation

| Document | Content |
| --- | --- |
| [Front-end technology selection](docs/tech/front.md) | web and mobile clients: options compared, criteria, scores, choice |
| [Back-end technology selection](docs/tech/back.md) | application server and background hooks |
| [Persistence technology selection](docs/tech/db.md) | database and data model sketch |
| [Additional features](docs/features/additional-features.md) | selected features, learning rationale, owners, acceptance criteria |
| [Architecture questions](docs/architecture/architecture-questions.md) | the technical question investigated by each member |
| [Project management](docs/management/management.md) | method, GitHub Project, Git workflow, hooks, Bruno, Obsidian |
| [Task breakdown](docs/management/task-breakdown.md) | tasks of the MVP and Final milestones, with owners, weeks and dependencies |
| [Proofs of concept](poc/README.md) | the two stacks built to compare the technologies, and their [results](poc/RESULTS.md) |
| [Contributing](.github/CONTRIBUTING.md) | setup, branches, commits, hooks, secrets, API testing, pull requests |

## Team

PA, Pierre, Tristan, Florian.