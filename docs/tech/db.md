# AREA: persistence technology selection

The database stores accounts, OAuth2 tokens, workflows whose nodes have variable parameters, the state of hooks and the execution history. The server and the hook worker write to it at the same time.

## Options

- **A: PostgreSQL**: relational, transactions and constraints, JSONB for variable data, best supported by Django.
- **B: MySQL / MariaDB**: relational and widespread, but weaker JSON support.
- **C: MongoDB**: a workflow fits in one document, but no foreign keys and no official Django ORM support.
- **D: SQLite**: a single file, ideal for tests, but one writer at a time.

## Comparison

Scores from 1 (poor) to 5 (excellent), weight in brackets. For team skills, 0 means nobody knows the technology.

| Criterion (weight) | A: PostgreSQL | B: MySQL | C: MongoDB | D: SQLite |
| --- | --- | --- | --- | --- |
| Security (3) | 5 | 4 | 4 | 2 |
| Integrity and transactions (3) | 5 | 5 | 3 | 4 |
| Semi-structured data (2) | 5 | 3 | 5 | 2 |
| Concurrency (2) | 5 | 4 | 4 | 1 |
| Django integration (2) | 5 | 4 | 1 | 5 |
| Team skills (2) | 2 | 0 | 0 | to score |
| Operations in Docker (1) | 5 | 5 | 5 | 4 |
| **Weighted total** | **69** | **54** | **46** | **38 (without skills)** |

- **Security**: PostgreSQL offers fine-grained roles and TLS. In every case, OAuth2 tokens are encrypted by the application before being stored.
- **Integrity**: a unique constraint on (workflow, event id) prevents an event from being processed twice, even with two workers.

## Evidence

Options A and C were used in `poc/`. Options B and D are compared on paper.

| Option | Where | Result |
| --- | --- | --- |
| A: PostgreSQL | `poc/1/db/run_poc.sh`, `poc/1/server` | workflow with a condition and 4 reactions stored as rows; JSONB query served by its index; two concurrent inserts of the same event keep only one; backup and restore with identical data |
| C: MongoDB | `poc/2/db/check_mongo.js`, `poc/2/server` | same workflow as one document; a reference to a missing user is accepted, showing the lack of referential integrity; results to record after the first run |

## Decision

**PostgreSQL**, with relational tables for entities and JSONB for the parameters of workflow nodes. Nodes and links are rows, so the model sets no maximum on the number of reactions.

Accepted consequences: part of the validation of JSONB parameters happens in code, and some PostgreSQL-specific features tie us to this engine.

The proofs of concept in `poc/` were removed after the MVP. They remain available in the [`v1` tag](https://github.com/p-maciejewski/Area/tree/v1/poc).
