# AREA: project management method and tools

## 1. Summary

We work with a **Kanban flow organised around the 3 project milestones** (Plan, MVP, Final), tracked in a single **GitHub Project**. Work items are **GitHub issues** created from custom templates (bug, feature). Quality rules are enforced locally by **Lefthook** git hooks and remotely by the CI and branch protection. The API is tested by hand with a shared **Bruno** collection. Team knowledge (research, meeting notes, decisions in progress) lives in an **Obsidian** vault.

| Need | Tool |
| --- | --- |
| Planning and task tracking | GitHub Project (board + roadmap views) |
| Milestones | GitHub milestones: Plan, MVP, Final |
| Work items | GitHub issues with custom templates (bug report, feature request) |
| Local quality checks | Lefthook (protected branch, conflict markers, secrets, commit message) |
| Remote quality checks | GitHub rulesets protecting `main` and `dev`; GitHub Actions checking pull request titles today, plus lint, tests, build and secret scanning from the MVP |
| Manual API testing | Bruno collection committed in `api/Area/` |
| Knowledge base | Obsidian vault in `docs/notes/` |

## 2. Method

### Options considered

| Method | Principle | Fit for our project |
| --- | --- | --- |
| Scrum | fixed sprints (1 or 2 weeks), sprint planning, daily stand-up, review and retrospective, roles (product owner, scrum master) | rituals and roles are heavy for 4 students over a few weeks; the milestones already give us a fixed rhythm |
| Kanban | continuous flow on a board, limit on work in progress, no fixed sprint | light, visual, adapts to unequal workloads between members; needs discipline to avoid tasks piling up |
| Waterfall | sequential phases (design, build, test) | contradicts the subject, which expects plans to change based on evidence |

### Decision

**Kanban, organised by milestones**, because:

- the 3 milestones already split the project into fixed periods with clear deliverables, so Scrum sprints would add rituals without adding structure;
- members work on different layers (server, web, mobile, infrastructure) at different paces, which a continuous flow handles better than a shared sprint commitment;
- the board makes blocked tasks and overloaded members visible at a glance.

Rejected for this project: Scrum (too many rituals and roles for our size and duration), Waterfall (no room for the plan revisions the subject expects at the MVP milestone).

### Rules of the flow

- **Board columns**: Backlog, To do, In progress, In review, Done.
- **Work-in-progress limit**: at most 2 issues "In progress" per member, so tasks are finished before new ones are started.
- **Weekly sync** (about 30 minutes): review the board, move priorities, identify blocked tasks and rebalance work.
- **Milestone review**: before each defense, compare the plan with what actually happened and write down the meaningful changes, their reason and their cost (required at the MVP milestone).

## 3. GitHub Project

One GitHub Project holds every task of the whole project.

### Milestones

| Milestone | Content |
| --- | --- |
| Plan | technology selection documents and POCs, selection of additional features, architecture questions, task breakdown, this document |
| MVP | deployable product, end-to-end workflow with a trigger, at least two reactions and one condition, first technical documentation, CI, progress on at least a third of the feature points |
| Final | complete product, all selected features, documentation, accessibility audit, post-mortem, presentation |

### Issue fields

Each issue carries the information the subject requires for a task breakdown (actionable, scheduled, assigned, dependencies identified):

| Field | Purpose |
| --- | --- |
| Assignee | the member responsible |
| Milestone | Plan, MVP or Final |
| Start date and target date | custom project fields, used by the roadmap view |
| Area | custom field: server, web, mobile, infra, docs |
| Feature | custom field linking the issue to a selected additional feature (ENG-TEMPLATES, SEC-GDPR, etc.), or "core" |
| Dependencies | "Blocked by" list in the issue body (for example `Blocked by #12`) |

### Views

- **Board**: the Kanban flow, grouped by status.
- **Roadmap**: issues on a timeline using start and target dates, grouped by milestone.
- **By member**: issues grouped by assignee, to check that the workload is balanced.

### Issue templates

Custom templates live in `.github/ISSUE_TEMPLATE/` as GitHub issue forms, so every issue is created with the same structure. Blank issues are disabled (`config.yml`).

**Bug report** (`bug_report.yml`), title prefixed with `fix: `, label `bug`:

- description of the problem;
- steps to reproduce;
- expected and actual behaviour;
- commit or branch where it happens.

**Feature request** (`feature_request.yml`), title prefixed with `feat: `, label `enhancement`:

- need: the problem the feature solves;
- proposed solution;
- tasks, as a checklist of small steps.

The assignee, milestone, dates, area and related additional feature are set in the GitHub Project fields, not in the issue body. Dependencies are written in the body as `Blocked by #12`.

## 4. Git workflow

### Branches

| Branch | Role | Merged from |
| --- | --- | --- |
| `main` | stable version, delivered at each milestone | `dev`, through a pull request |
| `dev` | integration branch, where finished work is gathered | work branches, through pull requests |
| `<type>/<short-description>` | one branch per task, created from `dev` | |

Branch names are in lowercase with dashes, and the type is the same as for commits. Examples: `feat/workflow-validation`, `fix/oauth-refresh`, `docs/plan-docs`, `ci/leaks`.

### GitHub rulesets

Repository rulesets enforce the workflow on the GitHub side, so the rules apply even when a local hook is skipped:

- **`main` and `dev` are protected**: no direct push, no force push, no deletion; every change goes through a pull request;
- **required checks must pass** before a pull request can be merged: today the pull request title check, and from the MVP the lint, tests, build and secret scan;
- **at least one approval** from another member is required;
- **branch names must follow the convention** `<type>/<short-description>`, where `<type>` is one of the commit types (`feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `ci`...).

### Pull requests and commits

- Pull request titles follow the commit format; the `Conventional checks` workflow rejects the others.
- Pull requests reference their issue (`Closes #42`) so the board updates automatically.
- At least one other member reviews each pull request before it is merged.
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/): `feat(server): validate workflow references`, `fix(mobile): keep server address after restart`.

## 5. Lefthook

Lefthook runs the git hooks defined in `.lefthook.yml` at the repository root. Each check is a small script in `.lefthook/`. Every member installs the hooks once with `lefthook install` (see `CONTRIBUTING.md`).

| Hook | Script | Check | Status |
| --- | --- | --- | --- |
| `pre-commit` | `branch.sh` | no direct commit on a protected branch | active (`main`, `master`); `dev` to add |
| `pre-commit` | `conflict.sh` | no merge conflict markers left in staged files | active |
| `pre-commit` | `secrets.sh` | no secret in staged changes, checked by gitleaks | active |
| `pre-commit` | `files.sh` | no forbidden files (binaries, build outputs, archives) | placeholder, to complete at the start of the MVP |
| `commit-msg` | `commit.sh` | the message follows Conventional Commits, first line of 72 characters at most | active |
| `pre-push` | `build.sh` | the project builds before pushing | placeholder, to complete once the real project exists |

**Limit**: local hooks can be skipped with `--no-verify`. They are a fast feedback for members, not a guarantee. The guarantee comes from the GitHub rulesets on `main` and `dev` and from the required checks of each pull request.

## 6. API testing with Bruno

[Bruno](https://www.usebruno.com) is an open-source API client. Unlike Postman, it stores each request as a plain text `.bru` file, so the collection lives in the repository, is versioned with the code and is reviewed in pull requests like any other file.

### Why Bruno

| Need | How Bruno answers it |
| --- | --- |
| Every member tests the same requests | the collection is committed in `api/Area/` and shared through Git |
| Clients and server are built in parallel | client developers can call the real endpoints before their screens exist |
| No secret in the repository | sensitive values come from a local `api/Area/.env` file, ignored by Git |
| No account or cloud sync | the collection is only files on disk |

### Rules

- Every endpoint already tested is in `api/Area/`, organised in folders that follow the API (auth, services, workflows...).
- A pull request that adds or changes an endpoint also adds or updates its Bruno request.
- The base URL is a variable of the `local` environment, so the same requests work against another server.
- Passwords, tokens and OAuth secrets are never written in a `.bru` file: they are read from `api/Area/.env` with `{{process.env.VARIABLE}}`, and listed with harmless placeholders in `.env.example`.

The OpenAPI description served by the server remains the contract between clients and server. Bruno is a convenience for manual testing: it does not replace the OpenAPI description nor the automated tests.

## 7. Obsidian

The Obsidian vault in `docs/notes/` is the team's working knowledge base: research notes and POC findings before they become official documents, notes of the weekly sync (decisions, blocked tasks, changes of plan), and the progress of each member's architecture question.

- The vault is committed, so every member sees the same content; the personal workspace files of `.obsidian/` are ignored by Git.
- Official deliverables (technology selection documents, ADRs, README, CONTRIBUTING) stay as plain Markdown files in `docs/` and at the root, readable without Obsidian.
- No secret, token or personal data is written in the vault, since it is committed and scanned by gitleaks.
