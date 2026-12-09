# Dependency scanning (SEC-DEPS)

## What is scanned

| Part | Tool | Blocks from |
| --- | --- | --- |
| Server | `pip-audit` on `app/server/requirements.txt` | any known vulnerability |
| Web | `npm audit` on the `app/web` workspace | high |
| Mobile | `npm audit` on the `app/mobile` workspace | high |

`pip-audit` cannot filter by severity, so the server threshold is stricter than the clients' one.

The workflow `.github/workflows/dependencies.yml` runs on every pull request, on every push to `dev` and `main`, and everyday at 00:00.

## Where the report is

On each run of the **Dependencies** workflow, in the Actions tab: in the run summary, and as files in **Artifacts**.

## Accepted findings

| Date | Package | Severity | Part | Why it is accepted | Compensating measure | Review |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-12-09 | `minimatch`, through `@expo/fingerprint` | moderate | mobile | below the threshold; the only automatic fix installs an older Expo and breaks the app | used by Expo tooling, not by our code; checked again at each Expo update | next Expo update |

## How a new vulnerability reaches us

1. The Monday scan fails on `main` and GitHub sends an email to the maintainers.
2. Dependabot alerts appear in the Security tab of the repository.
3. A pull request that adds or updates a vulnerable package is blocked.

## Reproduce a blocked contribution

```bash
npm install lodash@4.17.15 -w app/web
```

In a pull request, **Web dependencies** fails, while the other checks pass. Close it without merging.