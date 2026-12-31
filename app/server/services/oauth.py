"""Subscription to a service with OAuth2: the server keeps tokens to act on the user's behalf.

Same authorization code flow with PKCE as the login (accounts/oauth.py), with three differences:
the attempt belongs to the logged-in user, the scopes open the service API, and the tokens are
stored encrypted instead of being thrown away.

To add an OAuth2 service: add it to SERVICES, its client to settings.OAUTH_PROVIDERS, and the
client page that receives the code to OAUTH_ALLOWED_REDIRECT_URIS.
"""

import logging
from datetime import timedelta

import requests
from django.conf import settings
from django.db import transaction
from django.utils import timezone

from accounts.oauth import (
    HTTP_TIMEOUT,
    OAuthError,
    consume_state,
    exchange_code,
    start_authorization,
)

from .models import Service, ServiceSubscription

logger = logging.getLogger(__name__)

# An access token this close to its expiry is refreshed before being used
REFRESH_MARGIN = timedelta(minutes=1)


def _revoke_github(subscription, credentials):
    # Revokes this token only, not the other ones of the OAuth App
    requests.delete(
        f"https://api.github.com/applications/{credentials['client_id']}/token",
        auth=(credentials["client_id"], credentials["client_secret"]),
        json={"access_token": subscription.access_token},
        headers={"Accept": "application/vnd.github+json"},
        timeout=HTTP_TIMEOUT,
    ).raise_for_status()


def _revoke_google(subscription, credentials):
    # Revoking the refresh token also revokes the access tokens made from it
    requests.post(
        "https://oauth2.googleapis.com/revoke",
        data={"token": subscription.refresh_token or subscription.access_token},
        timeout=HTTP_TIMEOUT,
    ).raise_for_status()


# The client ids and secrets are the ones of the login, in settings.OAUTH_PROVIDERS
SERVICES = {
    "github": {
        "authorize_url": "https://github.com/login/oauth/authorize",
        "token_url": "https://github.com/login/oauth/access_token",
        "scope": "repo",
        "extra_params": {},
        "revoke": _revoke_github,
    },
    "google": {
        "authorize_url": "https://accounts.google.com/o/oauth2/v2/auth",
        "token_url": "https://oauth2.googleapis.com/token",
        "scope": (
            "https://www.googleapis.com/auth/gmail.readonly "
            "https://www.googleapis.com/auth/gmail.send"
        ),
        # offline: a refresh token, so hooks keep working; consent: a new one on every subscription
        "extra_params": {"access_type": "offline", "prompt": "consent"},
        "revoke": _revoke_google,
    },
}


def _credentials(service):
    credentials = settings.OAUTH_PROVIDERS.get(service, {})
    if service not in SERVICES or not credentials.get("client_id"):
        raise OAuthError("This service is not available.")
    return credentials


def _refuse_disabled(service):
    # Not in _credentials: a user must still be able to unsubscribe from a disabled service
    if Service.objects.filter(name=service, enabled=False).exists():
        raise OAuthError("This service is disabled.")


def build_authorization_url(user, service, redirect_uri):
    """Create a subscription attempt for this user and return the provider URL."""
    _refuse_disabled(service)
    credentials = _credentials(service)
    return start_authorization(service, SERVICES[service], credentials, redirect_uri, user=user)


def token_fields(tokens):
    """Model fields from a token response. A missing refresh token keeps the stored one."""
    expires_in = tokens.get("expires_in")
    fields = {
        "access_token": tokens["access_token"],
        "expires_at": timezone.now() + timedelta(seconds=int(expires_in)) if expires_in else None,
    }
    if tokens.get("refresh_token"):
        fields["refresh_token"] = tokens["refresh_token"]
    return fields


def subscribe(user, service, code, state):
    """Check the state, exchange the code and store the tokens of the user at this service."""
    _refuse_disabled(service)
    credentials = _credentials(service)
    attempt = consume_state(service, state, user=user)
    config = SERVICES[service]
    try:
        tokens = exchange_code(config, credentials, code, attempt)
    except requests.RequestException as error:
        raise OAuthError("The service could not be reached.") from error

    # Providers omit the scope when it is the one requested. Google lets the user untick some.
    granted = tokens.get("scope", config["scope"]).replace(",", " ").split()
    if not set(config["scope"].split()) <= set(granted):
        raise OAuthError("Every requested permission is needed, please try again.")

    subscription, _ = ServiceSubscription.objects.update_or_create(
        user=user,
        service=service,
        defaults={**token_fields(tokens), "scope": " ".join(granted)},
    )
    return subscription


def _expires_soon(subscription):
    return subscription.expires_at is not None and subscription.expires_at - timezone.now() < REFRESH_MARGIN


def _refresh(subscription):
    if not subscription.refresh_token:
        raise OAuthError("The access to this service has expired, please subscribe again.")
    credentials = _credentials(subscription.service)
    try:
        response = requests.post(
            SERVICES[subscription.service]["token_url"],
            data={
                "client_id": credentials["client_id"],
                "client_secret": credentials["client_secret"],
                "grant_type": "refresh_token",
                "refresh_token": subscription.refresh_token,
            },
            headers={"Accept": "application/json"},
            timeout=HTTP_TIMEOUT,
        )
    except requests.RequestException as error:
        raise OAuthError("The service could not be reached.") from error
    tokens = response.json() if response.ok else {}
    if not tokens.get("access_token"):
        raise OAuthError("The service refused the access, please subscribe again.")
    for field, value in token_fields(tokens).items():
        setattr(subscription, field, value)
    subscription.save()


def get_access_token(subscription):
    """Return a usable access token, refreshed first if it expires soon.

    Call it before every request to the service. Raises OAuthError when the access is lost.
    """
    if not _expires_soon(subscription):
        return subscription.access_token
    with transaction.atomic():
        # Two workers must not refresh together: a provider may rotate the refresh token
        locked = ServiceSubscription.objects.select_for_update().get(pk=subscription.pk)
        if _expires_soon(locked):
            _refresh(locked)
    subscription.refresh_from_db()
    return subscription.access_token


def revoke(subscription):
    """Revoke the tokens at the provider. A failure is only logged: the tokens are deleted next anyway."""
    try:
        credentials = _credentials(subscription.service)
        SERVICES[subscription.service]["revoke"](subscription, credentials)
    except (OAuthError, requests.RequestException):
        # Never the tokens in the logs
        logger.warning(
            "Could not revoke the %s tokens of user %s", subscription.service, subscription.user_id
        )


def unsubscribe(subscription):
    """Revoke the tokens at the provider, then delete the subscription.

    The subscription is deleted even when the revocation fails: the user asked to stop sharing
    their account, and can still revoke the access from the provider settings.
    """
    revoke(subscription)
    subscription.delete()
