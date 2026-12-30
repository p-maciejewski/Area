# Dependency scanning (SEC-DEPS)

`.github/workflows/dependencies.yml` scans the server and both clients on every pull request, every push to `dev` and `main`, daily at 00:00 UTC, and on demand.

| Part | Tool | Blocks from |
| --- | --- | --- |
| Server | `pip-audit` | any known vulnerability (no severity filter) |
| Web, mobile | `npm audit` per workspace | high |

**Blocking**: the three jobs are required checks in the repository ruleset on `main` and `dev` (Settings > Rules), and direct pushes are forbidden, so a failing scan disables the merge.

**Report**: run summary and **Artifacts** (`dependencies-server`, `-web`, `-mobile`) of each run.

**New vulnerabilities reach us** through Dependabot alerts (Security tab), the daily scan on the default branch (checked in the Actions tab), and the next pull request, which stays blocked until the package is updated or the finding accepted.

**Handling a finding**: update to a fixed version; otherwise add a row below and dismiss the Dependabot alert as **Risk is tolerable** with a link here.

| Date | Package | Severity | Part | Why accepted | Compensating measure | Review |
| --- | --- | --- | --- | --- | --- | --- |
| | none at the moment | | | | | |

**Closed**: `minimatch` via `@expo/fingerprint` (moderate), accepted on 2026-12-09, fixed on 2026-12-29 by an `overrides` entry in the root `package.json` that forces version 11. Remove the entry once Expo asks for a fixed version itself.

## Attack scenario

| | |
| --- | --- |
| Claim | a dependency with a known vulnerability cannot be merged without a decision of the team |
| Attacker | anyone who reads public advisories and finds that AREA uses the vulnerable version |
| Target | the server, which holds the tokens of the users, and the browser of the users |
| Action | a pull request adds or keeps the vulnerable version, then the attacker uses the published flaw |
| Impact without the scan | nobody notices: the flaw reaches `main`, then the product |

## Reproduce a blocked contribution

```bash
git switch dev && git pull && git switch -c test/blocked-dependency
npm install lodash@4.17.15 -w app/web
git commit -am "test: add a vulnerable dependency to show the audit"
git push -u origin test/blocked-dependency
```

Open a pull request to `dev`: **Web dependencies** fails naming `lodash`, and **Merge** is disabled. Close it and delete the branch. For the server, use `requests==2.25.0`.

**Real case**: on 2026-12-29 the mobile audit blocked on `node-forge` 1.4.4 (high, through Expo). Fixed by updating it to 1.6.0 (commit `6ad8711`).

Recorded run: [mobile audit blocked by `node-forge`, 2026-12-29](https://github.com/p-maciejewski/Area/actions/runs/52487126035).

**Verification**: the same pull request without the vulnerable package passes the three jobs and can be merged. The difference between the two runs shows that the scan, and nothing else, blocked it.

## Limits

- Only published vulnerabilities are found: neither an unknown flaw, nor a malicious package that nobody reported.
- On the clients, `low` and `moderate` findings appear in the report but do not block.
- The system packages of the Docker images are not scanned.
- A finding does not prove that AREA uses the vulnerable function, and accepting one relies on our judgement.
