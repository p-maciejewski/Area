"""Hooks: Celery Beat checks the trigger of every enabled workflow, with no client open.

- poll_all runs on the schedule of settings.CELERY_BEAT_SCHEDULE and queues one poll_workflow
  per enabled workflow, so a slow or broken workflow never delays the others.
- poll_workflow asks the trigger for new events with what the hook saw last time (HookState),
  starts the workflow once per event, then stores the new state.
- First check: the state is empty. Triggers that watch a service (new issue, new mail...) only
  record where they stand and return no event, so enabling a workflow never replays what
  happened at the service before. The state is emptied again when the workflow is edited or
  enabled again (WorkflowSerializer.update).
- Order: events run before the state is saved. If the worker stops in between, the next check
  sees the same events again and handle_event skips the ones already recorded.
- Two checks of the same workflow never overlap: a PostgreSQL advisory lock is taken for the
  whole check, and a check that cannot get it is skipped (the next tick will do it).
"""

import logging

from celery import shared_task
from django.db import connection
from django.utils import timezone

from .engine import handle_event
from .models import HookState, Node, Workflow
from .registry import get_node_type

logger = logging.getLogger(__name__)

# First key of the advisory lock, so these locks never collide with other uses of pg locks
LOCK_NAMESPACE = 4242


@shared_task
def poll_all():
    """Queue a check for every enabled workflow."""
    for workflow_id in Workflow.objects.filter(enabled=True).values_list("id", flat=True):
        poll_workflow.delay(workflow_id)


def _try_lock(workflow_id):
    with connection.cursor() as cursor:
        cursor.execute("SELECT pg_try_advisory_lock(%s, %s)", [LOCK_NAMESPACE, workflow_id])
        return cursor.fetchone()[0]


def _unlock(workflow_id):
    with connection.cursor() as cursor:
        cursor.execute("SELECT pg_advisory_unlock(%s, %s)", [LOCK_NAMESPACE, workflow_id])


@shared_task
def poll_workflow(workflow_id):
    """Check the trigger of one workflow and run it for each new event.

    Returns the number of executions started, or None when the check was skipped.
    """
    if not _try_lock(workflow_id):
        return None
    try:
        return _poll(workflow_id)
    finally:
        _unlock(workflow_id)


def _poll(workflow_id):
    workflow = Workflow.objects.filter(pk=workflow_id, enabled=True).select_related("owner").first()
    if workflow is None:
        # Disabled or deleted since poll_all queued it
        return None
    trigger = workflow.nodes.filter(kind=Node.Kind.TRIGGER).first()
    node_type = trigger and get_node_type(trigger.service, trigger.action)
    if node_type is None:
        logger.warning("Workflow %s has no usable trigger", workflow.pk)
        return None

    hook_state, _ = HookState.objects.get_or_create(workflow=workflow)
    try:
        events, new_state = node_type.poll(trigger.parameters, dict(hook_state.data), workflow.owner)
    except Exception as error:  # noqa: BLE001 - one failing service must not stop the hooks
        # The message only: a traceback could carry request details
        logger.warning("Trigger of workflow %s failed: %s", workflow.pk, error)
        return 0

    started = 0
    for event in events:
        if handle_event(workflow, str(event["id"]), event.get("data", {})) is not None:
            started += 1
    hook_state.data = new_state
    hook_state.checked_at = timezone.now()
    hook_state.save(update_fields=("data", "checked_at"))
    return started
