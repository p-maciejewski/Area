# AREA: feature progress at the MVP

4 features in progress, 5 of 11 points.

| Feature | State | Evidence | Missing |
| --- | --- | --- | --- |
| SEC-DEPS (1) | done | `dependencies.yml` on every PR and daily; ruleset blocks; [dependencies.md](../security/dependencies.md) | |
| ENG-ADR (1) | done | [5 ADRs](../adr/README.md), dated, with status; 0004 covers the engine | |
| SYS-SECRETS (1) | in progress | gitleaks in CI and Lefthook; `.env.example`; secrets passed through the environment | `DJANGO_ALLOWED_HOSTS` hard-coded; log grep not recorded |
| ENG-ADMIN (2) | done | `/admin` staff only; users, services and workflows can be disabled; tokens hidden; audit in **Log entries**; [ADR 0005](../adr/0005-administration-area.md); `workflows/test_admin.py` | |

Not started: ENG-TEMPLATES, SEC-GDPR, SYS-HEALTH.
