"""Authenticated calls to a service API on behalf of a user, shared by the service clients.

Errors are raised with a message for the user: what the service answered, never the token,
since the message is stored in the execution history.
"""

import requests

from accounts.oauth import HTTP_TIMEOUT

from .oauth import access_token_for


class ServiceError(Exception):
    pass


def _detail(response):
    try:
        payload = response.json()
    except ValueError:
        return ""
    error = payload.get("error") if isinstance(payload, dict) else None
    # GitHub: {"message": ...}, Google: {"error": {"message": ...}}
    if isinstance(error, dict):
        return error.get("message", "")
    return payload.get("message", "") if isinstance(payload, dict) else ""


def call(user, service, label, method, url, error=ServiceError, headers=None, **kwargs):
    """Call url with the user's token at service and return the decoded JSON answer."""
    headers = {"Authorization": f"Bearer {access_token_for(user, service)}", **(headers or {})}
    try:
        response = requests.request(method, url, headers=headers, timeout=HTTP_TIMEOUT, **kwargs)
    except requests.RequestException as exception:
        raise error(f"{label} could not be reached ({type(exception).__name__}).") from None
    if not response.ok:
        path = url.split("://", 1)[-1].split("/", 1)[-1]
        message = f"{label} answered {response.status_code} on {method} /{path}: {_detail(response)}"
        raise error(message.rstrip(": "))
    return response.json() if response.content else {}
