"""Login with an external provider: authorization code flow + PKCE, shared by every provider.

- Google is an OpenID Connect provider: the identity comes from the id_token (see oidc.py).
- GitHub only speaks OAuth 2.0: the identity is read from its API with the access token.

This module only logs the user in. The access token is not kept: acting on the user's
behalf in a service (Gmail, GitHub issues...) is a separate flow (services/oauth.py), which
reuses the generic pieces below: start_authorization, consume_state and exchange_code.
"""

import base64
import hashlib
import secrets
from datetime import timedelta
from urllib.parse import urlencode

import requests
from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone

from .models import ExternalIdentity, OAuthState
from .oidc import OIDCError, new_nonce, verify_google_id_token

User = get_user_model()

STATE_LIFETIME = timedelta(minutes=10)
HTTP_TIMEOUT = 10
# Scheme of the mobile app, in app/mobile/app.json
MOBILE_SCHEME = "mobile://"


class OAuthError(Exception):
    """The login cannot be completed. The message is safe to show to the user."""


PROVIDERS = {
    "google": {
        "authorize_url": "https://accounts.google.com/o/oauth2/v2/auth",
        "token_url": "https://oauth2.googleapis.com/token",
        "scope": "openid email profile",
        "extra_params": {"prompt": "select_account"},
        "oidc": True,
    },
    "github": {
        "authorize_url": "https://github.com/login/oauth/authorize",
        "token_url": "https://github.com/login/oauth/access_token",
        "scope": "read:user user:email",
        "extra_params": {},
        "oidc": False,
    },
}


def get_credentials(provider):
    credentials = settings.OAUTH_PROVIDERS.get(provider, {})
    if provider not in PROVIDERS or not credentials.get("client_id"):
        raise OAuthError("This provider is not available.")
    return credentials


def _pkce_pair():
    verifier = secrets.token_urlsafe(64)
    digest = hashlib.sha256(verifier.encode()).digest()
    challenge = base64.urlsafe_b64encode(digest).rstrip(b"=").decode()
    return verifier, challenge


def provider_redirect(redirect_uri):
    """Address given to the provider for this client page.

    Providers refuse the address of an app (mobile://): they send the code to the web client,
    which forwards it to the app (app/web/public/mobile.html).
    """
    if redirect_uri.startswith(MOBILE_SCHEME):
        return f"{settings.WEB_URL}/mobile/{redirect_uri.removeprefix(MOBILE_SCHEME)}"
    return redirect_uri


def start_authorization(provider, config, credentials, redirect_uri, user=None, nonce=""):
    """Create an authorization attempt and return the provider URL to send the user to.

    user is set for a service subscription, so only that user can end the attempt.
    """
    if redirect_uri not in settings.OAUTH_ALLOWED_REDIRECT_URIS:
        raise OAuthError("This redirect address is not allowed.")
    redirect_uri = provider_redirect(redirect_uri)

    verifier, challenge = _pkce_pair()
    state = secrets.token_urlsafe(32)
    OAuthState.objects.create(
        state=state,
        provider=provider,
        user=user,
        code_verifier=verifier,
        redirect_uri=redirect_uri,
        nonce=nonce,
    )

    params = {
        "client_id": credentials["client_id"],
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": config["scope"],
        "state": state,
        "code_challenge": challenge,
        "code_challenge_method": "S256",
        **config["extra_params"],
    }
    if nonce:
        params["nonce"] = nonce
    return f"{config['authorize_url']}?{urlencode(params)}", state


def build_authorization_url(provider, redirect_uri):
    """Create a login attempt and return the provider URL to send the user to."""
    credentials = get_credentials(provider)
    config = PROVIDERS[provider]
    nonce = new_nonce() if config["oidc"] else ""
    return start_authorization(provider, config, credentials, redirect_uri, nonce=nonce)


def consume_state(provider, state, user=None):
    """Return the attempt and delete it, so a state works only once.

    A login attempt (user None) and a subscription attempt cannot be swapped.
    """
    with transaction.atomic():
        attempt = (
            OAuthState.objects.select_for_update()
            .filter(state=state, provider=provider, user=user)
            .first()
        )
        if attempt is None:
            raise OAuthError("Unknown or already used authorization attempt.")
        attempt.delete()
    if timezone.now() - attempt.created_at > STATE_LIFETIME:
        raise OAuthError("The authorization attempt has expired, please try again.")
    return attempt


def exchange_code(config, credentials, code, attempt):
    """Trade the authorization code for the provider tokens."""
    response = requests.post(
        config["token_url"],
        data={
            "client_id": credentials["client_id"],
            "client_secret": credentials["client_secret"],
            "code": code,
            "redirect_uri": attempt.redirect_uri,
            "grant_type": "authorization_code",
            "code_verifier": attempt.code_verifier,
        },
        headers={"Accept": "application/json"},
        timeout=HTTP_TIMEOUT,
    )
    data = response.json() if response.ok else {}
    if not data.get("access_token"):
        raise OAuthError("The provider refused the authorization.")
    return data


def _google_profile(token_data, attempt):
    # OIDC: the identity is the verified id_token, not an API call
    return verify_google_id_token(
        token_data.get("id_token"),
        client_id=get_credentials("google")["client_id"],
        expected_nonce=attempt.nonce,
    )


def _github_profile(token_data, attempt):
    # OAuth 2.0 only: ask GitHub's API who owns the access token
    headers = {
        "Authorization": f"Bearer {token_data['access_token']}",
        "Accept": "application/vnd.github+json",
    }
    user = requests.get("https://api.github.com/user", headers=headers, timeout=HTTP_TIMEOUT)
    user.raise_for_status()
    emails = requests.get(
        "https://api.github.com/user/emails", headers=headers, timeout=HTTP_TIMEOUT
    )
    emails.raise_for_status()
    # Only trust the primary address, and only if GitHub verified it
    primary = next((e for e in emails.json() if e.get("primary")), {})
    data = user.json()
    return {
        "subject": str(data["id"]),
        "email": primary.get("email", ""),
        "email_verified": bool(primary.get("verified")),
        "name": data.get("login", ""),
    }


PROFILE_READERS = {"google": _google_profile, "github": _github_profile}


def _unique_username(base):
    base = "".join(c for c in base if c.isalnum() or c in "._-")[:140] or "user"
    candidate = base
    while User.objects.filter(username__iexact=candidate).exists():
        candidate = f"{base}{secrets.randbelow(10000)}"
    return candidate


def _find_or_create_user(provider, profile):
    """Link the external identity to a local user, following the documented rules."""
    # 1. Identity already linked: log in that user
    identity = (
        ExternalIdentity.objects.select_related("user")
        .filter(provider=provider, subject=profile["subject"])
        .first()
    )
    if identity:
        return identity.user

    # An unverified address could belong to someone else: never use it
    if not profile["email"] or not profile["email_verified"]:
        raise OAuthError("Your account at this provider has no verified email address.")

    email = profile["email"].lower()
    with transaction.atomic():
        # 2. Same verified email as a local account: link to it
        user = User.objects.filter(email__iexact=email).first()
        if user is None:
            # 3. Unknown person: create an account without a local password
            user = User(email=email, email_verified=True, username=_unique_username(profile["name"] or email.split("@")[0]))
            user.set_unusable_password()
            user.save()
        elif not user.email_verified:
            # Whoever registered never proved they own this address: their password must not
            # open the account of the real owner, who just did
            user.email_verified = True
            user.set_unusable_password()
            user.save()
        ExternalIdentity.objects.create(
            user=user, provider=provider, subject=profile["subject"], email=email
        )
    return user


def complete_login(provider, code, state):
    """Check the state, exchange the code and return the matching local user."""
    attempt = consume_state(provider, state)
    try:
        token_data = exchange_code(PROVIDERS[provider], get_credentials(provider), code, attempt)
        profile = PROFILE_READERS[provider](token_data, attempt)
    except OIDCError as error:
        raise OAuthError(str(error)) from error
    except requests.RequestException as error:
        raise OAuthError("The provider could not be reached.") from error
    user = _find_or_create_user(provider, profile)
    if not user.is_active:
        raise OAuthError("This account is disabled.")
    return user