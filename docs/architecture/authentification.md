# AREA: authentication

Two separate questions, two separate flows:

- **Login** (who the user is): email and password, Google (OpenID Connect) or GitHub (OAuth 2.0). It ends with an AREA token.
- **Service subscription** (what AREA may do for the user): OAuth 2.0 with each service. It ends with provider tokens that the hooks use while the user is away.

## Login

| Method | Protocol | Identity proof |
| --- | --- | --- |
| Email and password | local | password checked by Django (salted hash, Django password validators) |
| Google | OpenID Connect, code flow with PKCE | `id_token` checked by the server: RS256 signature, issuer, audience, expiry, `nonce` |
| GitHub | OAuth 2.0, code flow with PKCE | GitHub API (`/user`, `/user/emails`) called with the access token |

```mermaid
sequenceDiagram
    participant C as Client (web or mobile)
    participant S as AREA server
    participant P as Provider
    C->>S: GET /api/auth/oauth/{provider}/authorize?redirect_uri=...
    S-->>C: authorization_url, state (stored with PKCE verifier and nonce)
    C->>P: user logs in
    P-->>C: redirect_uri?code&state
    C->>S: POST /api/auth/oauth/{provider}/callback {code, state}
    S->>P: code + PKCE verifier
    P-->>S: tokens (id_token for Google)
    S-->>C: AREA token
```

The mobile app asks for `mobile://...`, an address that providers refuse. The server gives them `WEB_URL/mobile/...` instead, and a page of the web client (`app/web/public/mobile.html`) forwards the code to the app, with a button because Chrome does not always open an app without a tap. Diagram: [mobile.md](mobile.md). The code alone is useless: the PKCE verifier and the client secret stay on the server.

What the server checks on every callback:

- `redirect_uri` is in `OAUTH_ALLOWED_REDIRECT_URIS`;
- `state` was issued by the server, is used once and is less than 10 minutes old (`OAuthState`);
- the code exchange carries the PKCE verifier, so an intercepted code is useless alone.

The provider tokens of a login are not kept: the login only proves who the user is.

## Email confirmation

A local account can only log in once its address is confirmed. Google and GitHub accounts are confirmed from the start: the provider verified the address.

1. `POST /api/auth/register` creates the account and sends a link to `WEB_URL/confirm-email?token=...`. It returns no AREA token.
2. The web client sends the token to `POST /api/auth/confirm`. The screen is still to be written.
3. Until then, `POST /api/auth/login` answers 403, only after the right password.

| Choice | Why |
| --- | --- |
| Token signed with `DJANGO_SECRET_KEY`, valid 24 hours, not stored | nothing to clean up; a modified or expired token is refused |
| The token names the account and the address | an old link does not confirm a new address |
| The link does not log in | a leaked email does not open the account |
| `confirm/resend` always answers 204 | it does not tell whether an account exists |
| A mail server failure keeps the account | the user asks for another email |

Limits: no rate limit on `register` and `confirm/resend` yet. `register` tells when an address is already used. Accounts created before this rule count as confirmed. Code: `accounts/confirmation.py`.

## Changing the password or the email

Both ask for the current password again: a stolen token alone cannot take the account.

| Choice | Why |
| --- | --- |
| A new password revokes the token and returns another one | every other device is logged out |
| The email changes only once the link sent to the new address is opened | a typing mistake does not lock the user out, and nobody uses the address of someone else |
| The old address is warned, without the link | the owner sees a change they did not ask for |
| The link names the old address and the password in use | it works once, and a new password cancels it |
| Same page (`/confirm-email`) and same endpoint (`/api/auth/confirm`) as a new account | one screen to write |
| Refused for an account created with Google or GitHub (`has_password` is false) | it has no password to prove who asks |

Code: `accounts/views.py`, `accounts/confirmation.py`. Tests: `accounts/test_settings.py`.

## Linking an external identity to a local account

1. The provider identity (`ExternalIdentity`: provider + `sub` or GitHub id) is known: log in to its account.
2. Otherwise, a local account has the same email **and** the provider verified it: link the identity to it.
   If that account was never confirmed, its password is removed: whoever registered did not prove they own the address, and must not keep access to the account of its real owner.
3. Otherwise, create an account without a local password.

An unverified email is never used to link, because it could belong to someone else.

## AREA token

- One token per user (Django REST Framework `Token`), sent as `Authorization: Bearer <token>`.
- Deleted on logout and on account deletion, replaced when the password changes. It has no expiry date yet.
- Mobile stores it with `expo-secure-store`, the web client in `sessionStorage`, cleared when the tab closes.

## Service subscriptions (delegated access)

Same code flow, state and PKCE as the login, with two extra checks: the attempt belongs to the user who started it, and every requested scope was granted.

| Step | Where |
| --- | --- |
| Tokens encrypted at rest (Fernet, key derived from `DJANGO_SECRET_KEY`) | `services/fields.py` |
| Refreshed one minute before expiry, row locked so two workers never refresh together | `services/oauth.py` |
| Revoked at the provider on unsubscribe and on account deletion, then deleted | `services/oauth.py` |
| Never shown in the API, the admin or the logs | `services/admin.py`, serializers |

Details and the provider setup are in [the server README](../../app/server/README.md#provider-setup).
