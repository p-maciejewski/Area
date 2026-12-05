# Contributing

Thanks for contributing! This guide explains how we work together:
setup, branches, commits, pull requests and continuous integration.

## Table of contents

- [Setup](#setup)
  - [Tools](#tools)
  - [Server (Django)](#server-django)
  - [Web client (React)](#web-client-react)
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
CREATE DATABASE area_db;
CREATE USER area_user WITH PASSWORD 'choose-a-password';
GRANT ALL PRIVILEGES ON DATABASE area_db TO area_user;
\c area_db
GRANT ALL ON SCHEMA public TO area_user;
\q
```

**3. Create a virtual environment and install the dependencies**

Recent Debian and Ubuntu versions refuse `pip install` outside a virtual
environment (`externally-managed-environment` error), so always use one:

```bash
cd app/server
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

If `python3 -m venv` fails, run `sudo apt install python3-venv python3-full` first.
Activate the environment (`source .venv/bin/activate`) in every new terminal.

When you add a dependency, update `requirements.txt` in the same commit:

```bash
pip install some-package
pip freeze > requirements.txt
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

```bash
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver
```

If `migrate` fails with `fe_sendauth: no password supplied`, `POSTGRES_PASSWORD`
is missing from your `.env`. To check your credentials outside Django:

```bash
psql -h localhost -U area_user -d area_db
```

### Web client (React)

The web client lives in `app/web`. It uses [React](https://react.dev),
[Vite](https://vite.dev) and [Tailwind CSS](https://tailwindcss.com) v4.

**1. Install Node.js**

Use a recent LTS version of Node.js (24 or later). Check your version:

```bash
node --version
```

**2. Install the dependencies**

```bash
cd app/web
npm install
```

Run `npm install` again every time `package.json` changes (after a `git pull`, for example).

**3. Run the development server**

```bash
npm run dev
```

The web client is available at http://localhost:4000. The page reloads
automatically when you save a file.

The port is set in `vite.config.ts`, with `strictPort` enabled: if port 4000
is already used, Vite stops with an error instead of silently switching to
another port. Free the port, or change it for one run only:

```bash
npm run dev -- --port 4001
```

**4. Build for production**

```bash
npm run build
npm run preview
```

`npm run build` writes the production files to `dist/`, and `npm run preview`
serves them locally to check the result.

**Tailwind CSS**

Tailwind v4 is loaded by the `@tailwindcss/vite` plugin and imported in
`src/index.css` with `@import "tailwindcss";`. There is no `tailwind.config.js`
nor `postcss.config.js`: customize colors, fonts and spacing directly in the CSS
with `@theme`. Many online tutorials still describe Tailwind v3
(`npx tailwindcss init -p`): do not follow them.

**Adding a dependency**

```bash
npm install some-package       # used by the app at runtime
npm install -D some-package    # only used to build or develop
```

Commit `package.json` **and** `package-lock.json` together, so everyone gets
the same versions.

**Common errors**

| Error | Fix |
|---|---|
| `Cannot find package '@vitejs/plugin-react'` | run `npm install`; if the project uses SWC, import `@vitejs/plugin-react-swc` in `vite.config.ts` |
| `Port 4000 is already in use` | stop the other process using the port, or use `--port` |
| Tailwind classes have no effect | check that `tailwindcss()` is in the `plugins` of `vite.config.ts` and that `src/index.css` is imported in `src/main.tsx` |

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
    Run `python manage.py makemigrations`, then commit the new file in `migrations/`.
  - *Install dependencies*: a package is missing from `requirements.txt`.
    Run `pip freeze > requirements.txt` in your virtual environment and commit it.
  - *Start the server* or *Check that the server answers*: the server crashed.
    The error is in the last step, *Show server logs*.
    Reproduce it locally with `python manage.py runserver`.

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
- never use *Squash and merge* or *Rebase and merge*.

Since pull requests are not squashed, **every commit of your branch ends up in
the history of `dev`**. Before asking for a review, clean up your branch:
rename unclear commits and merge `fixup` commits with `git rebase -i dev`
(see [Continuous integration](#continuous-integration)).
- delete the branch after merging.