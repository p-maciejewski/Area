# Contributing

Thanks for contributing! This guide explains how we work together:
setup, branches, commits, pull requests and continuous integration.

## Table of contents

- [Setup](#setup)
  - [Tools](#tools)
  - [Server (Django)](#server-django)
  - [JavaScript workspaces](#javascript-workspaces)
  - [Web client (React)](#web-client-react)
  - [Mobile client (React Native)](#mobile-client-react-native)
  - [Shared code](#shared-code)
  - [Everyday commands](#everyday-commands)
- [Branches](#branches)
- [Commits](#commits)
- [Git hooks](#git-hooks)
- [Continuous integration](#continuous-integration)
- [Secrets](#secrets)
- [Pull requests](#pull-requests)

## Setup

### Tools

Install [lefthook](https://lefthook.dev) and [gitleaks](https://github.com/gitleaks/gitleaks).
Both are required: without gitleaks, every commit is rejected.

On Ubuntu, install gitleaks from the official release:

```bash
# Get the latest release version number from GitHub
VERSION=$(curl -s https://api.github.com/repos/gitleaks/gitleaks/releases/latest | grep -Po '"tag_name": "v\K[^"]*')

# Download and extract the Linux binary
curl -sSfL "https://github.com/gitleaks/gitleaks/releases/download/v${VERSION}/gitleaks_${VERSION}_linux_x64.tar.gz" | tar -xz gitleaks

# Install it system-wide
sudo mv gitleaks /usr/local/bin/

# Check the installation
gitleaks version
```

On macOS: `brew install gitleaks`. On other systems, download the binary from the
[releases page](https://github.com/gitleaks/gitleaks/releases).

Install [Node.js](https://nodejs.org) 24 or later, and Python 3.12 or later.
Every command of the project is run through `npm run` from the root of the
repository (see [Everyday commands](#everyday-commands)).

Then enable the Git hooks once, at the root of the repository:

```bash
lefthook install
```

The hooks check your commits and pushes automatically (see [Git hooks](#git-hooks)).

### Server (Django)

The server lives in `app/server` and uses PostgreSQL.

**1. Install PostgreSQL**

```bash
sudo apt install postgresql
sudo systemctl enable --now postgresql
```

**2. Create the database and its user**

```bash
sudo -u postgres psql
```

```sql
CREATE ROLE area_user WITH LOGIN PASSWORD 'choose-a-password';
CREATE DATABASE area_db OWNER area_user;
\q
```

`area_user` owns the database, so it has every right on it. The password is
yours: it only has to match `POSTGRES_PASSWORD` in your `.env`.

**3. Create a virtual environment and install the dependencies**

Recent Debian and Ubuntu versions refuse `pip install` outside a virtual
environment (`externally-managed-environment` error), so the server uses one,
in `app/server/.venv`. From the root:

```bash
npm run server:install
```

If it fails on `python3 -m venv`, run `sudo apt install python3-venv python3-full` first.

The `npm run server:*` scripts use the Python of the virtual environment
directly, so you do not need to activate it. To use `pip` or `python` by hand,
activate it first:

```bash
source app/server/.venv/bin/activate
```

When you add a dependency, update `requirements.txt` in the same commit:

```bash
source app/server/.venv/bin/activate
pip install some-package
pip freeze > app/server/requirements.txt
```

**4. Configure your environment**

The `.env` file lives at the **root of the repository**, shared by every part
of the project. From the root:

```bash
cp .env.example .env
```

Then fill in `.env` with your own values, in particular `POSTGRES_PASSWORD`.
The `.env` file is ignored by Git (see [Secrets](#secrets)).

**5. Apply the migrations and run the server**

From the root:

```bash
npm run server:migrate
npm run server:superuser
npm run server
```

The server is available at http://localhost:8080, and its administration
interface at http://localhost:8080/admin.

If `migrate` fails with `fe_sendauth: no password supplied`, `POSTGRES_PASSWORD`
is missing from your `.env`. To check your credentials outside Django:

```bash
psql -h localhost -U area_user -d area_db
```

### JavaScript workspaces

The web client, the mobile client and the shared code are
[npm workspaces](https://docs.npmjs.com/cli/using-npm/workspaces), declared in
the `package.json` at the root of the repository:

| Workspace | Folder | Content |
|---|---|---|
| `web` | `app/web` | web client (React, Vite, Tailwind CSS) |
| `mobile` | `app/mobile` | Android client (React Native, Expo, NativeWind) |
| `@area/shared` | `app/shared` | TypeScript code used by both clients |

**1. Install the dependencies**

Always run `npm install` **from the root of the repository**, never inside
`app/web` or `app/mobile`:

```bash
npm install
```

It installs every workspace at once, in a single `node_modules` and a single
`package-lock.json` at the root. Run it again every time a `package.json`
changes (after a `git pull`, for example).

**2. Run the clients**

See [Everyday commands](#everyday-commands).

**Adding a dependency**

Add it from the root, to the workspace that needs it, with `-w`:

```bash
npm install some-package -w app/web       # used by the app at runtime
npm install -D some-package -w app/web    # only used to build or develop
```

For the mobile client, use `npx expo install` from `app/mobile`: it picks the
version compatible with the installed Expo SDK, and still updates the root
`package-lock.json`.

```bash
cd app/mobile
npx expo install some-package
```

Commit `package.json` **and** the root `package-lock.json` together, so
everyone gets the same versions. The workspaces must not have their own
`package-lock.json`: they are ignored by Git.

### Web client (React)

The web client lives in `app/web`. It uses [React](https://react.dev),
[Vite](https://vite.dev) and [Tailwind CSS](https://tailwindcss.com) v4.

The port is set in `vite.config.ts`, for both `server` (development) and
`preview` (production), with `strictPort` enabled: if port 4000 is already
used, Vite stops with an error instead of silently switching to another port.
Free the port, or change it for one run only:

```bash
npm run web -- --port 4001
```

**Development or production in the code**

Vite provides `import.meta.env.DEV` and `import.meta.env.PROD`:

```ts
// Local server in development, deployed server in production
const API_URL = import.meta.env.DEV
  ? "http://localhost:8080"
  : import.meta.env.VITE_API_URL;
```

Only variables starting with `VITE_` are available in the web client. They end
up in the code sent to the browser, so **never put a secret in a `VITE_`
variable**.

**Tailwind CSS**

Tailwind v4 is loaded by the `@tailwindcss/vite` plugin and imported in
`src/index.css` with `@import "tailwindcss";`. There is no `tailwind.config.js`
nor `postcss.config.js`: customize colors, fonts and spacing directly in the CSS
with `@theme`. Many online tutorials still describe Tailwind v3
(`npx tailwindcss init -p`): do not follow them for the web client.

**Common errors**

| Error | Fix |
|---|---|
| `Cannot find package '@vitejs/plugin-react'` | run `npm install` from the root; if the project uses SWC, import `@vitejs/plugin-react-swc` in `vite.config.ts` |
| `Port 4000 is already in use` | stop the other process using the port, or use `--port` |
| Tailwind classes have no effect | check that `tailwindcss()` is in the `plugins` of `vite.config.ts` and that `src/index.css` is imported in `src/main.tsx` |

### Mobile client (React Native)

The mobile client lives in `app/mobile`. It uses [Expo](https://expo.dev) and
[NativeWind](https://www.nativewind.dev) v4 to write Tailwind classes in
React Native.

**Run it on your phone**

1. Install the **Expo Go** app on your Android phone.
2. Run `npm run mobile` from the root of the repository.
3. Scan the QR code with Expo Go. Your phone and your computer must be on the
   same network.

To use an Android emulator instead, press `a` in the terminal once Expo is running.

**Development or production in the code**

React Native provides the global `__DEV__`, which is `true` in development
and `false` in production.

The address of the application server must stay configurable by the user in
the app: do not hard-code it.

**NativeWind and Tailwind versions**

NativeWind v4, the current stable version, uses **Tailwind CSS v3**, while the
web client uses Tailwind CSS v4. The class names are the same, but the
configuration differs:

| | Web client | Mobile client |
|---|---|---|
| Tailwind version | v4 | v3 |
| Configuration | `@theme` in `src/index.css` | `tailwind.config.js` |
| CSS entry point | `src/index.css` | `global.css` |

The NativeWind setup is spread over `tailwind.config.js`, `global.css`,
`babel.config.js`, `metro.config.js` and `nativewind-env.d.ts`. Do not change
these files without a good reason.

When you create a new folder containing components, add it to `content` in
`tailwind.config.js`, otherwise its Tailwind classes are ignored.

**Common errors**

| Error | Fix |
|---|---|
| Tailwind classes have no effect | restart with `npx expo start --clear` (from `app/mobile`) to clear the cache; check that the file is covered by `content` in `tailwind.config.js` and that `global.css` is imported in `app/_layout.tsx` |
| `className` is rejected by TypeScript | check that `nativewind-env.d.ts` exists in `app/mobile` |
| Expo Go cannot connect | your phone and computer must be on the same network; otherwise run `npx expo start --tunnel` |

### Shared code

`app/shared` is the `@area/shared` package, imported by both clients:

```ts
import { createApiClient, type Service } from "@area/shared";
```

Put in it the code that does not depend on the interface:

- the types of the API (`Service`, `Action`, `Reaction`...);
- the API client (requests to the application server);
- the translations of both clients;
- constants and validation functions.

Do **not** put React components in it: the web client uses HTML elements
(`<div>`) and the mobile client uses React Native ones (`<View>`).

The package is used directly from its TypeScript source (`src/index.ts`):
there is no build step, and changes are picked up immediately by
`npm run web` and `npm run mobile`.

### Everyday commands

Every command runs from the root of the repository, with `npm run <name>`.
They are defined in the `scripts` of the root `package.json`.

**Run the project**

| Command | Mode | What it does |
|---|---|---|
| `npm run dev` | development | runs the server and the web client together, in one terminal (`Ctrl+C` stops both) |
| `npm run server` | development | Django server on http://localhost:8080 |
| `npm run web` | development | Vite dev server on http://localhost:4000, reloads on save |
| `npm run web:prod` | production | builds the web client into `app/web/dist`, then serves it on http://localhost:4000 |
| `npm run mobile` | development | Expo dev server, reloads on save |
| `npm run mobile:prod` | production | same code, minified and without development checks |

`npm run dev` does not start the mobile client: Expo shows a QR code and waits
for key presses, which does not work well mixed with other logs. Run
`npm run mobile` in a second terminal.

The real production setup is `docker compose up`. The `:prod` scripts are
only used to check locally that the production build works.

**Manage the server**

| Command | What it does |
|---|---|
| `npm run server:install` | creates the virtual environment and installs `requirements.txt` |
| `npm run server:migrate` | applies the migrations to the database |
| `npm run server:migrations` | creates the migration files after a model change |
| `npm run server:superuser` | creates an administrator account |
| `npm run server:shell` | opens a Python shell with Django loaded |
| `npm run server:test` | runs the server tests |
| `npm run manage -- <command>` | runs any other Django command, for example `npm run manage -- showmigrations` |

Everything after `--` is passed to `manage.py`.

**After a `git pull`**

Someone may have added a dependency or a migration. Run:

```bash
npm install
npm run server:install
npm run server:migrate
```

## Branches

| Branch | Role |
|---|---|
| `main` | Stable versions only. No direct commits. |
| `dev` | Integration branch. No direct commits. |
| `feat/...`, `fix/...`, ... | One branch per task, created from `dev`. |

Branch names follow `type/short-description`, in lowercase with dashes.
The type is the same as for commits.

```bash
git switch dev
git pull
git switch -c feat/oauth-login
```

Examples: `feat/oauth-login`, `fix/token-refresh`, `docs/install-guide`, `chore/update-gitignore`.

## Commits

Commits follow the [Conventional Commits](https://www.conventionalcommits.org) specification.
This format is **checked automatically**, by a Git hook on your machine and by the CI.
A commit that does not follow it is rejected.

### Format

```
type(scope): description

optional body

optional footer
```

| Part | Required | Rules |
|---|---|---|
| `type` | yes | one of the types below, in lowercase |
| `(scope)` | no | the part of the project concerned, in lowercase: letters, digits, `.` `_` `-` `/` |
| `!` | no | right before `:`, marks a breaking change |
| `: ` | yes | a colon right after the type or scope, then one space |
| `description` | yes | a short summary of the change |
| body | no | details, after a blank line |
| footer | no | references to issues, after a blank line |

**The first line is 72 characters maximum.**

Common scopes: `server`, `web`, `mobile`, `db`, `auth`, `docker`.

### Types

| Type | Use it for | Example |
|---|---|---|
| `feat` | a new feature | `feat(server): add github oauth login` |
| `fix` | a bug fix | `fix(auth): refresh expired tokens` |
| `docs` | documentation only (README, comments) | `docs: add database setup instructions` |
| `style` | formatting only, no code change | `style(server): apply black formatting` |
| `refactor` | code change without behavior change | `refactor(server): split area views` |
| `perf` | performance improvement | `perf(db): add index on user email` |
| `test` | adding or changing tests | `test(auth): add login failure tests` |
| `build` | dependencies, Docker images | `build(server): add psycopg dependency` |
| `ci` | GitHub Actions | `ci: add gitleaks workflow` |
| `chore` | maintenance (.gitignore, hooks, config...) | `chore: ignore python virtual environments` |
| `revert` | reverting a previous commit | `revert: remove github oauth login` |

Not sure which type to use? Ask yourself: *does this change what the program does?*

- yes, it adds something: `feat`
- yes, it fixes something: `fix`
- no, it only reorganizes the code: `refactor`
- no, it only changes files around the code: `docs`, `build`, `ci`, `chore`, `test`

### Writing a good description

- Use the **imperative mood**, as if giving an order: "add", "fix", "remove", not "added" or "adds".
- Start with a **lowercase** letter.
- **No period** at the end.
- Say **what** the commit does, not how. The how is in the code.

A good test: the description should complete the sentence
*"If applied, this commit will..."*.

### Examples

Accepted:

```
feat: add area creation endpoint
fix(auth): reject expired tokens
docs(readme): explain how to run the tests
build(server): switch database to postgresql
refactor(server)!: change about.json format
```

Rejected:

| Message | Why |
|---|---|
| `update` | no type |
| `Feat: add login` | type in uppercase |
| `feat:add login` | missing space after the colon |
| `fix : crash` | space before the colon |
| `update: settings` | unknown type |
| `feat(Server): add login` | scope in uppercase |
| a first line over 72 characters | too long, move the details to the body |

### Body and footer

Use `git commit` without `-m` to open your editor and write a full message:

```
fix(auth): reject expired tokens

Expired OAuth tokens were still accepted until the provider
returned an error. They are now checked before each request.

Closes #12
```

- Leave a **blank line** after the first line.
- Explain **why** the change was needed, if it is not obvious.
- `Closes #12` closes issue 12 automatically when the commit reaches the default branch.

### Breaking changes

If a change breaks something that worked before (API routes, response format,
environment variables), add `!` after the type or scope, and explain it in the footer:

```
refactor(server)!: rename DB_PASSWORD to POSTGRES_PASSWORD

BREAKING CHANGE: DB_PASSWORD is no longer read. Update your .env file.
```

### One commit, one change

- Keep commits **small and focused**: one logical change per commit.
- Do not mix a fix and a new feature in the same commit.
- Commit **code that works**.

### Automatic exceptions

Messages generated by Git itself are always accepted:
`Merge ...`, `Revert ...`, `fixup! ...`, `squash! ...`.

`fixup!` and `squash!` commits are only accepted while you work on your branch.
Since pull requests are merged without squashing, combine them with their target
commit before the merge:

```bash
git rebase -i --autosquash dev
git push --force-with-lease
```

## Git hooks

| When | Check |
|---|---|
| commit | no direct commit on `main` or `master` |
| commit | no forbidden files: binaries, `*.o`, `vgcore.*`, `build/`... |
| commit | no leftover merge conflict markers (`<<<<<<<`, `>>>>>>>`) |
| commit | no secret (password, API key, token...) in the staged changes, checked by gitleaks |
| commit | the commit message follows the format above |
| push | the project compiles |

`git commit --no-verify` skips the hooks. **Do not use it**, except in a real emergency,
and tell the team. The CI runs the same checks again (see
[Continuous integration](#continuous-integration)), so skipping a hook locally
only delays the failure.

## Continuous integration

GitHub Actions run on every push and pull request. A pull request can only be
merged when every check is green.

| Workflow | File | Runs on | Check |
|---|---|---|---|
| Secret leak detection | `.github/workflows/leaks.yml` | push, pull request | no secret in the commits (whole history on push, PR commits on pull request) |
| Conventional checks: `pr-title` | `.github/workflows/conventional.yml` | pull request | the PR title follows the [commit format](#commits) |
| Conventional checks: `commits` | `.github/workflows/conventional.yml` | pull request | every commit of the PR follows the [commit format](#commits) |
| Main source branch | `.github/workflows/main.yml` | pull request to `main` | the source branch is `dev` |
| Mirror | `.github/workflows/mirror.yml` | push | copies the repository to the mirror repository |
| Server | `.github/workflows/server.yml` | push, pull request, only when `app/server` changes | the Django configuration is valid, no migration is missing, migrations apply on a fresh PostgreSQL database, and the server starts and answers |

If a check fails, open the **Details** link of the check on the pull request
to read the logs.

- **Secret leak detection** fails: follow [If a secret was pushed](#if-a-secret-was-pushed).
- **`pr-title`** fails: edit the title of the pull request; the check runs again automatically.
- **`commits`** fails: rename the faulty commits, then force push your branch:

  ```bash
  # Rewrite the commits of your branch since dev
  git rebase -i dev
  # In the editor, replace "pick" by "reword" on each commit to rename
  git push --force-with-lease
  ```

  Only do this on your own task branch, never on `dev` or `main`.

- **Main source branch** fails: your pull request targets `main` from another
  branch than `dev`. Edit the pull request and change its base branch to `dev`.
- **Server** fails: open the logs and look at the first failing step.
  - *Check for missing migrations*: you changed a model without its migration.
    Run `npm run server:migrations`, then commit the new file in `migrations/`.
  - *Install dependencies*: a package is missing from `requirements.txt`.
    Run `pip freeze > app/server/requirements.txt` with the virtual environment activated, and commit it.
  - *Start the server* or *Check that the server answers*: the server crashed.
    The error is in the last step, *Show server logs*.
    Reproduce it locally with `npm run server`.

### Branch protection

`main` and `dev` are protected by GitHub rulesets:

| Rule | `main` | `dev` |
|---|---|---|
| Direct push | blocked | blocked |
| Force push and deletion | blocked | blocked |
| Pull request required | yes | yes |
| Review required | yes | yes (at least one) |
| CI must be green | yes, including `check-source` | yes |
| Allowed source branch | `dev` only | any task branch |

## Secrets

Never commit a secret: passwords, API keys, OAuth client secrets, tokens,
Django `SECRET_KEY`, private keys, Android keystores.

- Real values go in your local `.env` file, which is ignored by Git.
- `.env.example` lists every variable with a description and a harmless placeholder.
  When you add a variable, add it there too.
- In the code, read values from the environment, never write them directly:

  ```python
  # Good: the value comes from .env
  "PASSWORD": os.environ.get("POSTGRES_PASSWORD", ""),
  ```

- If gitleaks blocks your commit, remove the secret from the file, use an
  environment variable instead, and stage the file again.
- If gitleaks reports a false positive, ask the team before adding an exception
  to `.gitleaks.toml`. Every exception must be justified.

To scan the whole repository and its history by hand:

```bash
gitleaks git --redact --verbose .
```

### If a secret was pushed

Removing the commit is **not enough**: the secret stays in the Git history and
may already have been copied.

1. **Revoke it immediately** with the service that issued it (regenerate the key, change the password).
2. Replace it with an environment variable.
3. Tell the team, and record the revocation (date, service, proof) in the documentation.

## Pull requests

- One pull request = one topic. Keep it small (ideally under 400 changed lines).
- Target `dev`. Only `dev` is merged into `main`: a pull request to `main` from
  any other branch is blocked by the CI.
- The **title follows the same format as commits**: `feat(server): add github oauth login`.
  It is checked by the CI and becomes the title of the merge commit.
- Fill in the template, and link the issue with `Closes #12`.
- Open it as a **Draft** while it is not finished.

Before merging:

- at least **one review** from another team member;
- all review comments are resolved;
- the CI is green (see [Continuous integration](#continuous-integration)).

Merging:

- `feat/...`, `fix/...` into `dev`: **Create a merge commit**;
- `dev` into `main`: **Create a merge commit**;

Since pull requests are not squashed, **every commit of your branch ends up in
the history of `dev`**. Before asking for a review, clean up your branch:
rename unclear commits and merge `fixup` commits with `git rebase -i dev`
(see [Continuous integration](#continuous-integration)).
- delete the branch after merging.