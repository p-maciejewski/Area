# AREA: architecture questions

Each member investigates one significant technical question. Each answer becomes an architecture decision record (ADR) in `docs/adr/`.

| Member | Question | Why it matters | How we decide |
| --- | --- | --- | --- |
| PA | What happens when a reaction fails in the middle of a workflow: stop, continue with the next ones, or retry? And what about the reactions that already ran, such as an email already sent? | the subject requires the failure semantics of workflows to be documented, and a reaction that already ran cannot be undone | prototype of a workflow with 4 reactions where the third one fails, comparing the three behaviours |
| Pierre | How do we link a Google (OIDC) identity to a local account, and store, refresh and revoke OAuth2 tokens? | hooks act on the user's behalf while they are away, and the subject requires this to be documented | prototypes of the Google login and of one service connection |
| Pierre | How does a hook detect an event exactly once, even if the worker restarts? | the subject forbids processing the same event twice and calls it a decision to defend | already shown in POC 1: the database rejects a duplicated event |
| Tristan | Should the builder be a canvas of blocks or a list of steps, and which one is accessible? | it is the most complex screen, and it must meet WCAG AA | two prototypes, audited and tested with the keyboard only |
| Florian | How does the mobile app connect securely and stay up to date? | the subject requires a configurable server address and secure login on mobile | partly shown in POC 1 (address setting, encrypted token), then tried on the emulator: [ADR 0006](../adr/0006-mobile-connection.md) |
