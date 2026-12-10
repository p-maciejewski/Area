"""Subscription to a service with OAuth2: the server keeps tokens to act on the user's behalf.

Same authorization code flow with PKCE as the login (accounts/oauth.py), with three differences:
the attempt belongs to the logged-in user, the scopes open the service API, and the tokens are
stored encrypted instead of being thrown away.

To add an OAuth2 service: add it to SERVICES, its client to settings.OAUTH_PROVIDERS, and the
client page that receives the code to OAUTH_ALLOWED_REDIRECT_URIS.
"""

from datetime import timedelta

import requests
from django.conf import settings
from django.utils import timezone

from accounts.oauth import OAuthError, consume_state, exchange_code, start_authorization

from .models import ServiceSubscription

# The client ids and secrets are the ones of the login, in settings.OAUTH_PROVIDERS
SERVICES = {
    "github": {
        "authorize_url": "https://github.com/login/oauth/authorize",
        "token_url": "https://github.com/login/oauth/access_token",
        "scope": "repo",
        "extra_params": {},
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
    },
}


def _credentials(service):
    credentials = settings.OAUTH_PROVIDERS.get(service, {})
    if service not in SERVICES or not credentials.get("client_id"):
        raise OAuthError("This service is not available.")
    return credentials


def build_authorization_url(user, service, redirect_uri):
    """Create a subscription attempt for this user and return the provider URL."""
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
