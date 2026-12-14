# ADR 0004: what the engine does when a node fails

- **Date**: 2026-12-14
- **Status**: accepted
- **Author**: PA

## Why it deserves a record

It decides what users see when a partner service fails, and it is costly to change later: retrying needs every reaction to be safe to repeat. The subject asks for the failure semantics of workflows to be documented and defended. It answers PA's architecture question (`docs/architecture/architecture-question.md`).

## Context

A workflow runs its reactions one after the other on external services. Any of them can fail: the service is down, the user revoked the access, or the service refuses a value. A reaction that already ran cannot be undone: a comment is posted, an email is sent. The worker running a workflow can also stop in the middle, during a deployment for example.

Later nodes often use the values of earlier ones (`{{ label.labels }}`), so they depend on them. Retries and idempotency (ENG-RETRY) are not in our selection.

## Options

| Option | What the product would look like |
| --- | --- |
| **A. Stop at the first failure, undo nothing, run each event at most once** | The history shows the steps that ran, then the failed step with its message. The execution is `failed`. The user fixes the cause and acts by hand if needed. |
| B. Skip the failed node and continue | The history shows a failed step followed by more steps. Nodes that reference the failed one run with empty values: "the bug is now labelled ()". The execution needs a third status, such as `partial`. |
| C. Retry the failed node, or the whole run, later | The history shows retries. A run cut by a worker restart starts again, so the reactions before the failure run twice: two identical comments. Avoiding this needs an idempotency key per reaction, which the GitHub and Gmail APIs we use do not offer. |
| D. Undo the reactions that already ran | Each reaction needs an inverse. Most have none: an email cannot be unsent. |

For this project, B is rejected because our missing value rule (an empty text) would turn a failure into a wrong message without any error. C is the job of ENG-RETRY, which we did not select. D does not fit reactions without an inverse.

When the worker stops mid-run, the same choice appears for the event: record it before the run (it runs at most once) or after (at least once, possibly twice).

## Decision

Option A, implemented in `app/server/workflows/engine.py`:

- `execute` stops at the first node that raises. The step stores the message, the execution becomes `failed`, and the following nodes do not run.
- Nothing is undone.
- `handle_event` stores the event id (`ProcessedEvent`, unique per workflow) before running, so an event starts a workflow at most once, even with two workers.

## Consequences

- Every failure is visible with its message in the history, which the web and mobile clients show.
- No reaction is ever run twice.
- A short outage of a service loses the rest of the run for that event. The user has to act by hand.
- A run cut by a worker stop stays `running` in the history, with no end time.
- Independent reactions after the failed one do not run either.

To revisit if ENG-RETRY is selected, or if every reaction gets a way to be repeated safely: retries per node would then become possible.

## Evidence

- `workflows/test_engine.py`: `test_a_failure_stops_the_execution` (the node after the failed one never runs, the error is stored), `HandleEventTests` (the same event twice gives one execution).
- `services/test_github.py`: the MVP workflow, run end to end with GitHub mocked.
- Only option A was built. B and C were compared on paper against the reactions of the MVP (GitHub comments and labels, Gmail sending).
