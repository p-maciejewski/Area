# AREA: feature progress at the MVP

4 features in progress, 5 of 11 points.

| Feature | State | Evidence | Missing |
| --- | --- | --- | --- |
| SEC-DEPS (1) | done | `dependencies.yml` on every PR and daily; ruleset blocks; [dependencies.md](../security/dependencies.md) | |
| ENG-ADR (1) | done | [4 ADRs](../adr/README.md), dated, with status; 0004 covers the engine | |
| SYS-SECRETS (1) | in progress | gitleaks in CI and Lefthook; `.env.example`; secrets passed through the environment | `DJANGO_ALLOWED_HOSTS` hard-coded; log grep not recorded |
| ENG-ADMIN (2) | in progress | `/admin` staff only; disabled users cannot log in; tokens hidden; admin history | disabling a service |

Not started: ENG-TEMPLATES, SEC-GDPR, SYS-HEALTH.
