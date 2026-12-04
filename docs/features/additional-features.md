# AREA: selection of additional features

The group has 4 members, so the subject requires a total difficulty of at least **D >= 2 x 4 = 8**. We select **7 features for a total of 11 points**, across 3 domains.

| ID | Topic | Domain | Points | Owner |
| --- | --- | --- | --- | --- |
| ENG-TEMPLATES | Shareable templates | Software engineering | 3 | PA, Tristan |
| SEC-GDPR | Personal data compliance | Security | 2 | Pierre |
| ENG-ADMIN | Administration area | Software engineering | 2 | Tristan |
| SEC-DEPS | Dependency scanning | Security | 1 | Pierre |
| SYS-HEALTH | Health checks | Systems | 1 | Pierre |
| SYS-SECRETS | Secrets management | Systems | 1 | Pierre |
| ENG-ADR | Architecture decision records | Software engineering | 1 | PA |
| **Total** | | | **11** | |

## Why this selection

- **Safety margin**: 11 points instead of 8. A feature counts only when all its acceptance criteria are met, so the largest one (ENG-TEMPLATES, 3 points) can fail without dropping below the threshold.
- **Three domains**: software engineering, security and systems, as the subject recommends.
- **Fits our stack**: most features build on Django, Docker Compose and the CI we already use.

## What each feature brings and teaches us

| ID | Need | What we learn |
| --- | --- | --- |
| ENG-TEMPLATES | share an automation without sharing credentials | designing a portable, versioned and tamper-proof file format, with an all-or-nothing import |
| SEC-GDPR | let users see, export and delete their personal data themselves | the lifecycle of personal data, and enforcing retention in code |
| ENG-ADMIN | let support administer the product without seeing user tokens | role-based access, and what an administrator must not see |
| SEC-DEPS | detect vulnerable dependencies and block serious ones | supply chain risk, and when a vulnerability can be accepted |
| SYS-HEALTH | show which dependency is failing | monitoring dependencies with checks that never hang |
| SYS-SECRETS | prove no secret leaks through code, images or logs | secret hygiene across the whole delivery chain |
| ENG-ADR | keep the reasons behind architecture choices | arguing decisions against real alternatives |

The selection can be revised once, at the MVP milestone, then it is frozen.