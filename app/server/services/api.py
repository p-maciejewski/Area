"""Requests to a service API on behalf of a user, with the tokens of their subscription."""

import requests

from accounts.oauth import HTTP_TIMEOUT

from .models import ServiceSubscription
from .oauth import get_access_token


class ServiceError(Exception):
    """A request to a service failed. The message is meant for the user."""


def call(user, service, method, url, **kwargs):
    """Send a request to the service as the user and return the JSON answer.

    Raises ServiceError when the user is not subscribed or the service refuses, and OAuthError
    when the access is lost. The engine records the message in the execution history.
    """
    subscription = ServiceSubscription.objects.filter(user=user, service=service).first()
    if subscription is None:
        raise ServiceError(f"Subscribe to {service} first.")
    headers = {"Authorization": f"Bearer {get_access_token(subscription)}", "Accept": "application/json"}
    try:
        response = requests.request(method, url, headers=headers, timeout=HTTP_TIMEOUT, **kwargs)
    except requests.RequestException as error:
        raise ServiceError(f"{service} could not be reached.") from error
    if not response.ok:
        raise ServiceError(f"{service} answered {response.status_code}.")
    return response.json()
