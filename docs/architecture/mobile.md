# AREA: mobile client

How the Android app connects to the server, returns from Google or GitHub, and keeps its data current. Why it works this way: [ADR 0006](../adr/0006-mobile-connection.md). Commands and rules for the code: [app/mobile/README.md](../../app/mobile/README.md).

## Screens

| Screen | File in `app/mobile/src/app` | What it does |
| --- | --- | --- |
| Login, registration, server address | `login.tsx`, `register.tsx`, `server.tsx` | reachable without an account |
| Home | `(tabs)/index.tsx` | number of enabled workflows, latest executions and their errors |
| Workflows | `(tabs)/workflows.tsx` | enable, disable, history, delete |
| Settings | `(tabs)/settings.tsx` | theme, text size, language, account, services, server address, export, deletion of the account |
| Return from a provider | `auth/callback.tsx`, `services/callback/[service].tsx` | finish a login or the connection of a service |

`lib/auth.tsx` sends a user without a token to the login screen.

## Secure connection

| Need | How |
| --- | --- |
| Configurable server address | typed by the user, kept on the phone, used by every request (`lib/api.ts`) |
| Session | AREA token sent as `Authorization: Bearer`, stored encrypted with `expo-secure-store` (Android Keystore) |
| Google and GitHub | authorization code with PKCE. The client secret, the PKCE verifier and the provider tokens never reach the phone |
| Provider page | opened in a browser tab, not in a WebView: the app cannot read the password |

### Return to the app

Google and GitHub send the code to a web address registered with them, not to `mobile://...`. A page of the web client makes the link:

```mermaid
sequenceDiagram
    participant A as App
    participant S as AREA server
    participant P as Google or GitHub
    participant W as Web client (mobile.html)
    A->>S: authorize, redirect_uri = mobile://services/callback/github
    S-->>A: provider address, with redirect_uri = WEB_URL/mobile/services/callback/github
    A->>P: opened in a browser tab, the user accepts
    P->>W: code, state
    W->>A: mobile://services/callback/github?code&state
    A->>S: code, state and AREA token
    S->>P: code, PKCE verifier and client secret
```

- The page only answers on two kinds of address (`app/web/nginx.conf`): login and services.
- It shows a button, because Chrome may refuse to open an app when the user did not tap.
- Another app could also declare `mobile://` and read the code. It could not use it: the exchange needs the verifier and the secret kept by the server, and the `state` of a service belongs to one user.

## Fresh data

| Data | When it is loaded |
| --- | --- |
| Workflows, latest executions, services | each time the tab opens |
| Home and workflows | also when the user pulls the list down |
| Theme, text size, language | at start and after the login, from the account |

There is no push notification and no periodic refresh: an execution that ends while a screen is open appears at the next refresh.

## Known limits

- The app accepts HTTP, needed for a local server. A deployed server must use HTTPS, or the token travels in clear.
- Logging out also logs out the web client: a user has one token. If the server does not answer, the phone forgets the token but the server keeps it.
- The home sends one request per workflow to read the executions.
- Only services with a node that needs an account are listed. The list comes from the server, so a new one appears without an update of the app.
