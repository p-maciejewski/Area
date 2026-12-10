# Dependency scanning (SEC-DEPS)

Vulnerable dependencies are detected automatically on every contribution, for the server and both clients, and a contribution above the threshold cannot be merged.

## What is scanned

| Part | Tool | Blocks from |
| --- | --- | --- |
| Server | `pip-audit` on `app/server/requirements.txt` | any known vulnerability |
| Web | `npm audit` on the `app/web` workspace | high |
| Mobile | `npm audit` on the `app/mobile` workspace | high |

`pip-audit` cannot filter by severity, so the server threshold is stricter than the clients' one: any known vulnerability blocks.

## When it runs

The workflow `.github/workflows/dependencies.yml` runs:

- on every pull request;
- on every push to `dev` and `main`;
- every day at 00:00 UTC, on the default branch, to catch vulnerabilities disclosed after a package was added;
- by hand, from the Actions tab (**Run workflow**).

## How a contribution is blocked

A failing scan alone only marks the pull request in red. What prevents the merge is the **repository ruleset** on `main` and `dev`:

- the jobs **Server dependencies**, **Web dependencies** and **Mobile dependencies** are required status checks;
- a pull request whose required checks fail cannot be merged;
- direct pushes to these branches are not allowed, so every change goes through a pull request and its checks.

The ruleset is in **Settings > Rules > Rulesets**. Only the repository administrators can change it.

## Where the report is

On each run of the **Dependencies** workflow, in the Actions tab:

- in the run summary, as a readable report for each part;
- as files in **Artifacts** (`dependencies-server`, `dependencies-web`, `dependencies-mobile`), kept with the run.

## How a new vulnerability reaches us

1. **Dependabot alerts** are enabled. GitHub compares the dependencies of the default branch with its advisory database and lists every match in **Security and quality > Dependabot > Vulnerabilities**. Repository members who watch the repository are notified.
2. **The daily scan** runs the same audit as the pull requests on the default branch. If a vulnerability was disclosed since the last change, the run fails. GitHub emails the failure of a scheduled run only to the person who last changed the schedule, so the Actions tab is the place the whole team checks.
3. **The next pull request** that touches a vulnerable package, or any pull request after the daily scan fails, is blocked by the ruleset until the package is updated or the finding is accepted below.

## Handling a finding

1. Update the package to a fixed version if one exists, in a pull request to `dev`.
2. If no fix is possible yet, record the finding in the table below, with a compensating measure and a review date.
3. In Dependabot, dismiss an accepted alert with the reason **Risk is tolerable** and a link to this table.

## Accepted findings

| Date | Package | Severity | Part | Why it is accepted | Compensating measure | Review |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-12-09 | `minimatch`, through `@expo/fingerprint` | moderate | mobile | below the threshold; the only automatic fix installs an older Expo and breaks the app | used by Expo tooling, not by our code; checked again at each Expo update | next Expo update |

## Reproduce a blocked contribution

Add a dependency with a known vulnerability in a test branch:

```bash
git switch dev && git pull
git switch -c test/blocked-dependency
npm install lodash@4.17.15 -w app/web
git commit -am "test: add a vulnerable dependency to show the audit"
git push -u origin test/blocked-dependency
```

Open a pull request to `dev`. Expected result:

- **Web dependencies** fails and its report names `lodash`;
- the other checks pass;
- the **Merge** button is disabled by the ruleset.

Close the pull request without merging and delete the branch.

The same works for the server with an old package, for example `requests==2.25.0` in `app/server/requirements.txt`: **Server dependencies** fails.

Recorded run: _add the link to the pull request and its failed run here_.