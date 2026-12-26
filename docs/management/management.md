# AREA: project management method and tools

## Method

| Method | Why not / why |
| --- | --- |
| Scrum | sprints, rituals and roles are too heavy for 4 people over a few weeks |
| Waterfall | no room for the plan changes the subject expects at the MVP |
| **Kanban** | **chosen**: light, visual, adapts to members working at different paces |

We work in a **Kanban flow organised by the 3 milestones** (Plan, MVP, Final):

- board columns: Backlog, To do, In progress, In review, Done;
- at most 2 issues in progress per member;
- a weekly sync to review the board and rebalance work;
- before each defense, a review of what changed in the plan and why.

## Tools

| Need | Tool |
| --- | --- |
| Tasks and planning | GitHub Project: one issue per task, with assignee, milestone, dates and dependencies (`Blocked by #12`) |
| Issues | templates for bugs and features in `.github/ISSUE_TEMPLATE/` |
| Git workflow | `main` (stable) and `dev` (integration) protected by rulesets; one branch per task named `type/short-description`; pull requests reviewed by another member |
| Commits | Conventional Commits, checked by a hook and by the pull request title check |
| Local checks | Lefthook: protected branch, merge conflicts, secrets (gitleaks), commit message |
| Shared secrets | Infisical Cloud (US region, project `Area`), for the team only: the project starts from `.env.example` without it |
| API testing | Bruno collection in `api/Area/` |
| Knowledge base | Obsidian vault in `docs/notes/` |

From the MVP, the CI also runs the lint, tests, build and secret scan on every pull request.
