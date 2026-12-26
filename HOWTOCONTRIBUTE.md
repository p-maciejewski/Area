# How to extend AREA

This guide explains how to add Services, Actions, REActions and workflow nodes.
For branches, commits and pull requests, see [CONTRIBUTING.md](.github/CONTRIBUTING.md).

> Draft: the TODO items depend on the node registry (M11) and the engine (M13).

## Vocabulary

| Term | Meaning |
| --- | --- |
| Service | a third-party product the user subscribes to |
| Action | an event detected by a hook, used as a trigger node |
| REAction | a task performed in the service, used as a reaction node |
| Condition | an optional node that sends the run into one of two branches |

## Add a Service

1. If it uses OAuth2, create the application on the provider's website and
   request only the scopes you need.
2. Add its variables to `.env.example`, with a description and a harmless
   placeholder. The product must still start when they are not filled in.
3. Add the real values in Infisical (project `Area`, environment `dev`), and tell
   the team to run `npm run secrets1` from `poc/`.
4. Read the values from the environment. Never write them in the code, a
   Dockerfile or a log.
5. Register the service. TODO: file and interface.
6. Check that it appears in `about.json`.

## Add an Action

1. Declare its parameters and the keys it publishes, such as `trigger.subject`.
2. Give each event a stable identifier: the same event must always have the same
   one, because the database accepts it only once per workflow.
3. Register it. TODO: file and interface.
4. Test that an event received twice runs the workflow once.

## Add a REAction

1. Declare its parameters and the keys it publishes.
2. Set a timeout on every outbound call.
3. Return a clear error, without any token or secret in the message.
4. Register it. TODO: file and interface.
5. Test one success and one failure.

## Add a workflow node type

1. Declare the keys it may publish. A reference to any other key is rejected when
   the workflow is saved.
2. Substitution only replaces data: never evaluate a value supplied by the user.
3. Follow the documented policy for missing values. TODO: link.
4. Register it. TODO: file and interface.

## Before opening the pull request

- [ ] The tests pass.
- [ ] `.env.example` and Infisical are up to date.
- [ ] The stack starts from `.env.example` alone, without Infisical.
- [ ] No secret appears in the logs.
- [ ] The Bruno requests in `api/Area/` match any endpoint added or changed.
