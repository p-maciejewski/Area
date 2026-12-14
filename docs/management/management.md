# AREA: method and tools

**Kanban** organised by the 3 milestones (Plan, MVP, Final). Scrum was too heavy for 4 people; waterfall left no room for the plan changes the subject expects.

- Columns: Backlog, To do, In progress, In review, Done. At most 2 issues in progress per member.
- Weekly sync on the board; before each defense, a review of what changed and why.

| Need | Tool |
| --- | --- |
| Tasks | GitHub Project: one issue per task, assignee, milestone, dates, `Blocked by #n` |
| Git | protected `main` and `dev`, one branch per task, reviewed pull requests |
| Commits | Conventional Commits, checked by a hook and the CI |
| Local checks | Lefthook: protected branch, conflicts, gitleaks, commit message |
| CI | lint, tests, build, dependency and secret scans on every pull request |
| API testing | Bruno collection in `api/Area/` |