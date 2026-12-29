# AREA: front-end technology selection

We need a web client, the only one with the workflow builder, and an Android client that lists, enables and monitors workflows. Both must meet WCAG AA, offer two languages, and the APK must be built by Docker Compose.

## Options

- **A: React (web) + React Native with Expo (mobile)**: same language on both clients, the whole React ecosystem on the web.
- **B: React Native Web + React Native**: one codebase, but web accessibility and the builder go through an abstraction layer.
- **C: Angular (web) + Ionic (mobile)**: very structured, but the mobile app runs inside a WebView.
- **D: React (web) + Flutter (mobile)**: good Android rendering, but two languages and nothing shared.

## Comparison

Scores from 1 (poor) to 5 (excellent), weight in brackets.

| Criterion (weight) | A: React + RN | B: RN Web + RN | C: Angular + Ionic | D: React + Flutter |
| --- | --- | --- | --- | --- |
| Security (3) | 4 | 4 | 4 | 4 |
| Accessibility (3) | 5 | 3 | 4 | 4 |
| Code sharing (3) | 4 | 5 | 4 | 1 |
| Builder (2) | 5 | 3 | 3 | 5 |
| Team skills (2) | 3 | 3 | 3 | 1 |
| i18n (1) | 5 | 5 | 4 | 3 |
| Android build in Docker (1) | 4 | 4 | 4 | 4 |
| Ecosystem (1) | 5 | 3 | 4 | 4 |
| iOS bonus (1) | 5 | 5 | 4 | 5 |
| **Weighted total** | **74** | **65** | **64** | **55** |

- **Security**: React escapes content by default. On mobile, Expo stores tokens encrypted in the Android Keystore, while Ionic's standard storage is not encrypted.
- **Accessibility**: semantic HTML (A, C) is the most direct way to reach WCAG AA.

## Evidence

Options A and C were built in `poc/`. Options B and D are compared on paper.

| Option | Where | Result |
| --- | --- | --- |
| A: React + Expo | `poc/1/web`, `poc/1/mobile` | web build 70 kB gzip; Android bundle built; token stored encrypted |
| C: Angular + Ionic | `poc/2/web`, `poc/2/mobile` | web build 43 kB gzip; Android project generated; app runs in a WebView; token stored unencrypted |

## Decision

**React (web) + React Native with Expo (mobile).** We first leaned towards option B for its single codebase, but the comparison showed A scores higher on accessibility and the builder, so we changed before development started.

Accepted consequences: screens are written twice, which is acceptable since the mobile client has no builder; a shared package holds the API client and translations.

The proofs of concept in `poc/` were removed after the MVP. They remain available in the [`v1` tag](https://github.com/p-maciejewski/Area/tree/v1/poc).
