# ADR 0003: client frameworks

- **Date**: 2026-12-14 (choice made at the Plan milestone)
- **Status**: accepted
- **Author**: PA, from the comparison by the client team

## Why it deserves a record

The two clients are built by other members than the server, and both must meet WCAG AA in two languages. The framework decides how accessible the builder can be and how much code both clients share.

## Context

The web client holds the builder; the mobile client (Android) lists workflows, enables them and shows their history, and must store the login token securely. The comparison and its scores are in `docs/tech/front.md`.

## Options

| Option | What the product would look like |
| --- | --- |
| **A. React (web) + React Native with Expo (mobile)** | Two apps in TypeScript sharing an API client and translations; semantic HTML on the web. |
| B. React Native Web + React Native | One codebase for both; web accessibility and the builder go through an abstraction layer instead of plain HTML. |
| C. Angular (web) + Ionic (mobile) | The mobile app runs in a WebView, and its standard storage keeps the token unencrypted. |
| D. React (web) + Flutter (mobile) | Good Android rendering, but Dart and TypeScript: nothing shared. |

The group first leaned towards B for its single codebase. The comparison showed A ahead on accessibility and on the builder, so the choice changed before development started. C is rejected for the unencrypted token storage, D because nothing would be shared.

## Decision

React for the web client, React Native with Expo for the mobile client, and a shared package `app/shared` for the API client, the types and the translations.

## Consequences

- Screens are written twice. It is acceptable because the mobile client has no builder.
- The shared package must follow the OpenAPI description of the server.

## Evidence

- `poc/1/web`, `poc/1/mobile`: web build of 70 kB gzip, Android bundle built, token stored encrypted.
- `poc/2/web`, `poc/2/mobile` (option C): the app runs in a WebView and stores the token unencrypted.

The proofs of concept in `poc/` were removed after the MVP. They remain available in the [`v1` tag](https://github.com/p-maciejewski/Area/tree/v1/poc).
