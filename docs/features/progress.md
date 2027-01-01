# AREA: feature progress

State on 2027-01-01.

6 features started, 8 of 11 points; 6 points done.

| Feature | State | Evidence | Missing |
| --- | --- | --- | --- |
| SEC-DEPS (1) | done | `dependencies.yml` on every PR and daily; ruleset blocks; [dependencies.md](../security/dependencies.md) | |
| ENG-ADR (1) | done | [6 ADRs](../adr/README.md), dated, with status; 0004 covers the engine | |
| SYS-SECRETS (1) | done | gitleaks in CI and Lefthook; `.env.example`; secrets passed through the environment; [secrets.md](../security/secrets.md) | |
| SEC-GDPR (2) | in progress | [personal-data.md](../security/personal-data.md): inventory, export, deletion, retention, backups; [gdpr-evidence.md](../security/gdpr-evidence.md); `accounts/test_gdpr.py` | done in the mobile app; export and deletion buttons in the web client; evidence not recorded |
| ENG-ADMIN (2) | done | `/admin` staff only; users, services and workflows can be disabled; tokens hidden; audit in **Log entries**; [ADR 0005](../adr/0005-administration-area.md); `workflows/test_admin.py` | |
| SYS-HEALTH (1) | done | `GET /api/health`; [health.md](../architecture/health.md); `health/tests.py`; `docker compose stop db` answers 503 and names `database` | |

Not started: ENG-TEMPLATES.
