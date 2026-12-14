"""OpenID Connect: prove who the user is with the id_token signed by the provider.

Only Google is used as an OIDC provider. The id_token is accepted only if:
- it is signed by Google (RS256, checked with Google's public keys);
- it was issued by Google (iss);
- it was issued for this application (aud = our client id);
- it has not expired (exp);
- it carries the nonce of this login attempt (prevents replaying an old token).
"""

import secrets
from functools import lru_cache

import jwt

GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs"
# Google uses both forms in the "iss" claim
GOOGLE_ISSUERS = ("https://accounts.google.com", "accounts.google.com")
# Tolerated clock difference with Google, in seconds
CLOCK_LEEWAY = 60
HTTP_TIMEOUT = 10


class OIDCError(Exception):
    """The id_token cannot be trusted. The message is safe to show to the user."""


def new_nonce():
    return secrets.token_urlsafe(32)


@lru_cache(maxsize=1)
def _google_jwks_client():
    # Downloads Google's public keys once and keeps them in memory
    return jwt.PyJWKClient(GOOGLE_JWKS_URL, cache_keys=True, timeout=HTTP_TIMEOUT)


def verify_google_id_token(id_token, client_id, expected_nonce):
    """Check the id_token and return the identity it contains."""
    if not id_token:
        raise OIDCError("The provider did not send an identity token.")
    try:
        signing_key = _google_jwks_client().get_signing_key_from_jwt(id_token)
        claims = jwt.decode(
            id_token,
            signing_key.key,
            algorithms=["RS256"],
            audience=client_id,
            issuer=GOOGLE_ISSUERS,
            leeway=CLOCK_LEEWAY,
            options={"require": ["iss", "aud", "exp", "iat", "sub"]},
        )
    except jwt.PyJWKClientError as error:
        raise OIDCError("The provider could not be reached.") from error
    except jwt.InvalidTokenError as error:
        raise OIDCError("Invalid identity token.") from error

    # The nonce ties the token to this login attempt
    if not expected_nonce or not secrets.compare_digest(claims.get("nonce", ""), expected_nonce):
        raise OIDCError("Invalid identity token.")

    return {
        "subject": claims["sub"],
        "email": claims.get("email", ""),
        "email_verified": claims.get("email_verified") is True,
        "name": claims.get("given_name") or claims.get("name") or "",
    }