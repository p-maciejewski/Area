"""Small client of the Gmail API, used by the Google node types."""

import base64
import re
from email.message import EmailMessage
from email.policy import SMTP

from . import http

GMAIL = "https://gmail.googleapis.com/gmail/v1/users/me"
# One address, no display name: enough for a workflow, and nothing to inject
ADDRESS = re.compile(r"^[^@\s,<>\"]+@[^@\s,<>\"]+\.[^@\s,<>\"]+$")


class GoogleError(http.ServiceError):
    pass


def check_address(value):
    return [] if ADDRESS.match(value.strip()) else ["to must be one email address, like owner@example.com."]


def send_email(user, to, subject, body):
    """Send a plain text email from the user's Gmail account and return the Gmail message id."""
    to = to.strip()
    if check_address(to):
        raise GoogleError(f"{to!r} is not one email address.")
    message = EmailMessage(policy=SMTP)
    message["To"] = to
    # A line break would start a new header: keep the subject on one line
    message["Subject"] = " ".join(subject.split())
    message.set_content(body)
    raw = base64.urlsafe_b64encode(message.as_bytes()).decode()
    sent = http.call(user, "google", "Gmail", "POST", f"{GMAIL}/messages/send", error=GoogleError, json={"raw": raw})
    return sent["id"]
