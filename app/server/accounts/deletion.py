"""Deletion of an account (SEC-GDPR): the only way to delete a user, from the API or the admin."""

import logging
from concurrent.futures import ThreadPoolExecutor

from cryptography.fernet import InvalidToken
from django.contrib.admin.models import LogEntry
from django.contrib.contenttypes.models import ContentType
from django.db import transaction
from django.db.models import Q

from services.models import ServiceSubscription
from services.oauth import revoke
from workflows.models import Execution, Workflow

from .models import ExternalIdentity

logger = logging.getLogger(__name__)

# Replaces the name of the deleted objects in the audit of the admin
ANONYMOUS = "deleted account"


def _revoke_subscriptions(user):
    subscriptions = []
    for pk in user.subscriptions.values_list("pk", flat=True):
        try:
            subscriptions.append(ServiceSubscription.objects.get(pk=pk))
        except InvalidToken:
            # Encrypted with a lost key: nothing to send, and it must not prevent the deletion
            logger.warning("The tokens of subscription %s cannot be read, they are not revoked", pk)
    if subscriptions:
        # Together: one slow service after another would exceed the time allowed for a request
        with ThreadPoolExecutor(max_workers=len(subscriptions)) as executor:
            futures = {subscription.pk: executor.submit(revoke, subscription) for subscription in subscriptions}
        for pk, future in futures.items():
            # revoke handles the failures of the services: this is a bug, still no reason to keep the account.
            # Only the class of the error: its message could hold a token
            if future.exception():
                logger.error("Revoking subscription %s failed: %s", pk, type(future.exception()).__name__)


def _anonymize_audit(user):
    """Keep the lines of the audit (who did what, when), without what identifies the deleted user."""
    owned = {
        ExternalIdentity: user.identities.all(),
        ServiceSubscription: user.subscriptions.all(),
        Workflow: user.workflows.all(),
        Execution: Execution.objects.filter(workflow__owner=user),
    }
    about_user = Q(object_repr__icontains=user.email) | Q(
        content_type=ContentType.objects.get_for_model(user), object_id=str(user.pk)
    )
    for model, objects in owned.items():
        ids = [str(pk) for pk in objects.values_list("pk", flat=True)]
        about_user |= Q(content_type=ContentType.objects.get_for_model(model), object_id__in=ids)
    LogEntry.objects.filter(about_user).update(object_repr=ANONYMOUS)


def delete_account(user):
    """Revoke the tokens at the services, then delete the user and everything they own.

    A service that does not answer never prevents the deletion: the tokens are destroyed here anyway.
    """
    user_id = user.pk
    _revoke_subscriptions(user)
    with transaction.atomic():
        _anonymize_audit(user)
        # Cascades to the login token, identities, subscriptions, workflows and executions
        user.delete()
    # The only trace outside the database: needed to delete the account again after a restore
    logger.warning("Account %s deleted", user_id)
