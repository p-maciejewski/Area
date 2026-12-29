"""Confirmation of the email address of a new local account.

The link sent by email carries a token signed with SECRET_KEY, so nothing is stored for it.
It names the account and the address, and expires after CONFIRMATION_MAX_AGE. It only confirms
the address: it never logs anyone in.
"""

import logging
from urllib.parse import urlencode

from django.conf import settings
from django.core import signing
from django.core.mail import send_mail

from .models import User

logger = logging.getLogger(__name__)

# A signature made for another purpose is refused
SALT = "accounts.email-confirmation"
# Seconds
CONFIRMATION_MAX_AGE = 24 * 60 * 60


def make_token(user):
    return signing.dumps({"id": user.pk, "email": user.email}, salt=SALT)


def confirm(token):
    """Confirm the address named by the token. Returns False if the token is invalid or expired."""
    try:
        data = signing.loads(token, salt=SALT, max_age=CONFIRMATION_MAX_AGE)
    except signing.BadSignature:
        # Also covers an expired signature
        return False
    # The address is checked too: an old link does not confirm a new address
    return User.objects.filter(pk=data["id"], email=data["email"]).update(email_verified=True) == 1


def send_confirmation(user):
    link = f"{settings.WEB_URL}/confirm-email?{urlencode({'token': make_token(user)})}"
    try:
        send_mail(
            "Confirm your AREA account",
            f"Hello {user.username},\n\nOpen this link to confirm your email address:\n{link}\n\n"
            "It expires in 24 hours. If you did not create this account, ignore this email.",
            None,  # DEFAULT_FROM_EMAIL
            [user.email],
        )
    except OSError:
        # The account exists: the user can ask for another email. smtplib errors are OSErrors
        logger.exception("The confirmation email of user %s could not be sent.", user.pk)
