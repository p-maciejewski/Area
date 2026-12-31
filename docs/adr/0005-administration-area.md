# ADR 0005: administration area in the Django admin

- **Date**: 2026-12-29
- **Status**: accepted
- **Author**: Pierre

## Why it deserves a record

An administrator acts on the accounts of other people. Where this area lives decides how much code protects it, and the default choice of the framework shows too much: it needs limits that are easy to forget later.

## Context

ENG-ADMIN asks that support administers the product "without opening the database or stealing user credentials". Administrators must inspect and disable users and services, inspect workflows without learning third party tokens, and leave a trace of every change.

The area is for a few members of the team, not for the users of the product. The server already runs Django, which includes an admin.

## Options

| Option | What the product would look like |
| --- | --- |
| **A. Django admin, restricted** | `/admin/` on the server, with its own login and look, in English. Role, search, forms and audit come with the framework. We only write the limits and the switches. |
| B. Screens in the web client | An "Administration" menu for administrators, in the design and the languages of the product. It needs an administrator API, its permissions, its OpenAPI description, and an audit table of our own. |
| C. An external back-office tool plugged on the database | A separate application to deploy, with its own accounts. It writes in the database without going through the rules of the server. |

For this project, B is rejected because it rebuilds what Django provides, for a few internal users. C is rejected because support would work on the database itself, which the client refuses.

## Decision

Option A, with these limits:

- **Users**: can be disabled. Their password and email cannot be changed, and an external identity cannot be linked: each one would let an administrator log in as the user.
- **Services**: a `Service` row per service, with a switch. Rows are added from the code after each migrate.
- **Workflows**: only the switch can be changed. Editing nodes would skip the validation of the API.
- **Tokens**: the page listing the login tokens is removed; the tokens of the services are never shown.
- **Audit**: the log of Django (`LogEntry`), shown on a read-only page. List actions save objects one by one, so each change has its line.

`runnable_workflows()` in `workflows/tasks.py` is the single place that decides whether a workflow may run: workflow enabled, owner active, no disabled service. It is checked when a hook is queued, when the trigger is polled, and before the run, so events already queued stop too.

Events missed while something is disabled are ignored when it is enabled again. Replaying them would send days of late reactions at once.

## Consequences

- Little code to maintain, and the audit cannot be forgotten in a form of the admin.
- The area does not follow the design of the product and is not translated.
- Changes made outside the admin (shell, SQL) are not in the audit.
- A new model registered in the admin is editable by default: its limits must be written each time.
- The clients do not show that a service is disabled: the user only sees the refusal when subscribing.
- An owner can enable again a workflow that support disabled. Disable the account to prevent it.
- Since 2026-12-31, deleting a user in the admin revokes their tokens and anonymizes the audit, like a deletion by the user: see [personal-data.md](../security/personal-data.md).

To revisit if support grows beyond the team, or needs another language.

## Evidence

- `workflows/test_admin.py`: access refused to normal users, workflows stopped by a disabled user or service, queued events included, no token shown, no account takeover, audit.
- Before these limits, the default admin showed the login token of every user in clear.
