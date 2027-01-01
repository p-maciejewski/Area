# ADR 0006: how the mobile app connects and stays up to date

- **Date**: 2027-01-01
- **Status**: accepted
- **Author**: Pierre

## Why it deserves a record

The return from Google or GitHub carries a code that gives access to an account. The way it reaches the app touches the app, the server, the web client and the settings of each provider, so changing it later means changing all four. It answers Florian's architecture question (`docs/architecture/architecture-question.md`).

## Context

The subject asks for a configurable server address, a secure login and services connected through OAuth2, on Android too. The same Google and GitHub clients serve the web and the mobile app: our server exchanges the code, and keeps the client secret.

These providers return to addresses registered with them. The app first asked for `mobile://auth/callback`, which Google does not accept for a "Web application" client and which was not registered at GitHub.

During development, the server has no domain name and no HTTPS.

## Options: return from the provider

| Option | What the product would look like |
| --- | --- |
| **A. A page of the web client forwards the code to the app** | The user accepts on the provider page, in a browser tab, then sees a page with an "Open AREA" button. One client per provider, one flow for both clients. |
| B. Provider page in a WebView inside the app | The user never leaves the app. The app could read the password typed in the page, and Google refuses to log in from a WebView. |
| C. HTTPS links verified by Android (App Links) | The app opens without a button, and no other app can receive the code. It needs a public domain with HTTPS and a file that lists the signature of the APK. |
| D. SDK of each provider | The native account picker of Google. One SDK and one Android client per provider, and nothing equivalent for GitHub. |

For this project, B is rejected for security. C cannot run on a local stack, which is how the product is delivered and tested. D adds work for each new service and does not cover them all.

## Options: fresh data

| Option | What the product would look like |
| --- | --- |
| **A. Load when a tab opens, or when the user pulls down** | Current data each time the user looks for it. An execution that ends while the screen is open appears at the next refresh. |
| B. Ask the server every few seconds | The screen moves alone. More requests and battery, mostly for nothing: hooks run once a minute. |
| C. Push notifications | The user learns about a failure with the app closed. It needs Firebase, a device table and a sender on the server. |

For this project, B and C are rejected: the app is used to check and switch workflows, not to follow them live.

## Decision

Option A for both.

- The app asks the server for `mobile://...`. `provider_redirect()` in `accounts/oauth.py` gives the provider `WEB_URL/mobile/...` instead, and `app/web/public/mobile.html` links back to the app.
- Only the addresses in `OAUTH_ALLOWED_REDIRECT_URIS` are accepted, and nginx serves the page on the login and service addresses only.
- The client secret, the PKCE verifier and the provider tokens stay on the server. The phone only holds the AREA token, encrypted with `expo-secure-store`.
- The server address is typed by the user and kept on the phone.
- Screens load their data with `useFocusEffect`, and the home and the workflows with a pull to refresh.

Diagram and details: [mobile.md](../architecture/mobile.md).

## Consequences

- A new OAuth2 service needs no new code in the app: two addresses to register and one to allow.
- The mobile flow depends on the web client: if it is down, nobody can log in with Google or GitHub on mobile.
- The user may have to tap once more, because Chrome may refuse to open an app without a tap.
- Another app could declare `mobile://` and receive the code. It cannot exchange it without the verifier and the secret of the server.
- This flow cannot be tested in Expo Go, which does not open `mobile://`: it needs the APK, and `adb reverse` on a local stack.
- The app accepts HTTP for local servers. Outside of them, the AREA token would travel in clear: a deployment needs HTTPS.

To revisit once the product has a domain with HTTPS: option C would remove the button and the risk of another app using the same scheme.

## Evidence

- `services/test_oauth.py`, `test_mobile_app_gets_the_code_through_the_web_client`: the provider gets the web address at both steps, and an unknown `mobile://` address is refused.
- Tried on the emulator on 2027-01-01: GitHub refused the address until it was registered; a direct redirection from nginx to `mobile://` left a blank page, replaced by the page with a button.
- With the APK on the emulator (Android 17, x86_64), 2027-01-01: the user logs in and connects the GitHub service.
- Only option A was built. The others were compared on paper.
