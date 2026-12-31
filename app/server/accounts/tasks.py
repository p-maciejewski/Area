"""Retention (SEC-GDPR): old personal data is deleted every hour by Celery beat."""

from datetime import timedelta

from celery import shared_task
from django.conf import settings
from django.contrib.admin.models import LogEntry
from django.contrib.auth import get_user_model
from django.contrib.sessions.models import Session
from django.utils import timezone

from workflows.models import Execution, ProcessedEvent

from .models import OAuthState
from .oauth import STATE_LIFETIME


def expired():
    """What is kept too long, by name. The periods are explained in docs/security/personal-data.md."""
    now = timezone.now()
    history = now - timedelta(days=settings.EXECUTION_RETENTION_DAYS)
    unconfirmed = now - timedelta(days=settings.UNCONFIRMED_ACCOUNT_RETENTION_DAYS)
    audit = now - timedelta(days=settings.AUDIT_RETENTION_DAYS)
    return {
        # The steps go with their execution
        "executions": Execution.objects.filter(started_at__lt=history),
        "processed_events": ProcessedEvent.objects.filter(created_at__lt=history),
        # Never confirmed, so never used: the address may belong to someone who asked for nothing.
        # Administrators are created without confirmation
        "unconfirmed_accounts": get_user_model().objects.filter(
            email_verified=False, is_staff=False, last_login=None, workflows=None, subscriptions=None,
            date_joined__lt=unconfirmed,
        ),
        "login_attempts": OAuthState.objects.filter(created_at__lt=now - STATE_LIFETIME),
        "admin_sessions": Session.objects.filter(expire_date__lt=now),
        "audit": LogEntry.objects.filter(action_time__lt=audit),
    }


@shared_task
def purge_old_data():
    """Delete what is kept too long. Returns the number of rows deleted, by name."""
    counts = {}
    for name, queryset in expired().items():
        _, by_model = queryset.delete()
        counts[name] = by_model.get(queryset.model._meta.label, 0)
    return counts
