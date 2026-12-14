# ADR 0002: persistence

- **Date**: 2026-12-14 (choice made at the Plan milestone)
- **Status**: accepted
- **Author**: PA

## Why it deserves a record

The database holds the users, their encrypted tokens, their workflows and the history of every run. It also enforces two rules of the subject: no maximum on the number of reactions, and the same event never processed twice. Moving the data later is costly and risky.

## Context

A workflow is a small graph whose node parameters differ by node type. Hooks run in several workers at once, so the rule "one event, one run" must hold under concurrency. The comparison and its scores are in `docs/tech/db.md`.

## Options

| Option | What the product would look like |
| --- | --- |
| **A. PostgreSQL, nodes and links as rows, parameters in JSONB** | One table per entity. Unique constraints reject what can never be valid: two nodes with the same name, two branches that merge, an event processed twice. |
| B. MySQL or MariaDB | The same tables, with weaker JSON support for the parameters. |
| C. MongoDB | A workflow is one document, read in one query. No foreign keys and no official Django ORM: deleting a user, unique events and history links are checked by our code. |
| D. SQLite | A single file, but one writer at a time, which several hook workers would hit. |

B is rejected because PostgreSQL does the same with better JSON support. C is rejected for this project because Django and our integrity rules rely on relations and constraints. D is rejected because several hook workers write at the same time.

## Decision

PostgreSQL 16. Nodes and links are rows (`workflows_node`, `workflows_edge`); the parameters of a node are a JSON column; `ProcessedEvent` is unique per workflow and event id.

## Consequences

- No maximum of reactions: a workflow has as many node rows as it needs.
- The structure of a workflow is checked in two places: the constraints in the database, and the full checks in `workflows/validation.py` when it is saved.
- The parameters in JSON are checked by code, by each node type.
- OAuth2 tokens are encrypted by the application before reaching the database (`services/fields.py`).

## Evidence

- `workflows/tests.py`: a workflow with many reactions, unique node names, branches that cannot merge, the same event refused twice.
- The CI runs every test on PostgreSQL.
