"""Confirmation of an email address: of a new local account, or of an account that changes it.

The link sent by email carries a token signed with SECRET_KEY, so nothing is stored for it.
It names the account and the address, and expires after CONFIRMATION_MAX_AGE. It only confirms
the address: it never logs anyone in.

An account keeps its address until the link sent to the new one is opened. That link also names
the old address and the password in use, so it works once and dies if either one changes.
"""

import logging
from urllib.parse import urlencode

from django.conf import settings
from django.core import signing
from django.core.mail import send_mail
from django.db import IntegrityError, transaction
from django.utils.crypto import constant_time_compare

from .models import User

logger = logging.getLogger(__name__)

# A signature made for another purpose is refused
SALT = "accounts.email-confirmation"
CHANGE_SALT = "accounts.email-change"
# Seconds
CONFIRMATION_MAX_AGE = 24 * 60 * 60


def make_token(user):
    return signing.dumps({"id": user.pk, "email": user.email}, salt=SALT)


def make_change_token(user, new_email):
    return signing.dumps(
        {"id": user.pk, "email": user.email, "new_email": new_email, "password": user.get_session_auth_hash()},
        salt=CHANGE_SALT,
    )


def _read(token, salt):
    try:
        return signing.loads(token, salt=salt, max_age=CONFIRMATION_MAX_AGE)
    except signing.BadSignature:
        # Also covers an expired signature
        return None


def confirm(token):
    """Confirm the address named by the token. Returns False if the token is invalid or expired."""
    change = _read(token, CHANGE_SALT)
    if change:
        return _apply_change(change)
    data = _read(token, SALT)
    if data is None:
        return False
    # The address is checked too: an old link does not confirm a new address
    return User.objects.filter(pk=data["id"], email=data["email"]).update(email_verified=True) == 1


def _apply_change(data):
    user = User.objects.filter(pk=data["id"], email=data["email"]).first()
    if user is None or not constant_time_compare(data["password"], user.get_session_auth_hash()):
        return False
    try:
        with transaction.atomic():
            # Filtered again on the old address: the same link opened twice changes it once
            changed = User.objects.filter(pk=user.pk, email=data["email"]).update(
                email=data["new_email"], email_verified=True
            )
    except IntegrityError:
        # Someone else took the address since the link was sent
        return False
    return changed == 1


def _link(token):
    # One page of the web client for both kinds of links
    return f"{settings.WEB_URL}/confirm-email?{urlencode({'token': token})}"


def send_change_confirmation(user, new_email):
    """Send the link to the new address, then warn the old one. Returns False if the link was not sent."""
    try:
        send_mail(
            "Confirm your new AREA email address",
            f"Hello {user.username},\n\nOpen this link to use this address for your AREA account:\n"
            f"{_link(make_change_token(user, new_email))}\n\n"
            "It expires in 24 hours. If you did not ask for this change, ignore this email.",
            None,  # DEFAULT_FROM_EMAIL
            [new_email],
        )
    except OSError:
        logger.exception("The link to change the email of user %s could not be sent.", user.pk)
        return False
    try:
        send_mail(
            "Your AREA email address is about to change",
            f"Hello {user.username},\n\nSomeone asked to replace this address with {new_email}.\n\n"
            "If it was not you, change your password now: it cancels the request.",
            None,
            [user.email],
        )
    except OSError:
        logger.exception("The warning about the email change of user %s could not be sent.", user.pk)
    return True


def send_confirmation(user):
    link = _link(make_token(user))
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
