"""Hooks: Celery beat checks the trigger of every enabled workflow, the worker runs the events.

- check_hooks runs every HOOK_INTERVAL_SECONDS (Celery beat). It queues one check_workflow
  per enabled workflow, so a slow service only delays its own workflows.
- check_workflow calls poll on the trigger node type with the HookState of the workflow,
  saves the new state, then queues one run_event per new event.
- run_event calls handle_event: an event starts the workflow at most once, even if the same
  event is queued twice or the task is delivered again after a worker crash.
"""

import logging
from datetime import timedelta

from celery import shared_task
from django.conf import settings
from django.db.models import Q
from django.utils import timezone

from services.models import Service

from .engine import handle_event
from .models import HookState, Node, Workflow
from .registry import get_node_type

logger = logging.getLogger(__name__)


def runnable_workflows():
    """Enabled workflows whose owner is active and that use no disabled service."""
    disabled = Service.objects.filter(enabled=False).values("name")
    return Workflow.objects.filter(enabled=True, owner__is_active=True).exclude(nodes__service__in=disabled)


@shared_task
def check_hooks():
    """Queue a check of every enabled workflow. Returns the number of workflows queued."""
    ids = list(runnable_workflows().values_list("pk", flat=True))
    for workflow_id in ids:
        check_workflow.delay(workflow_id)
    return len(ids)


def _claim(workflow, now):
    """Mark the workflow as checked now, unless it was checked less than half an interval ago.

    The update is a single query, so two workers that receive the same workflow at the same
    time cannot both poll it: only one of them changes the row.
    """
    HookState.objects.get_or_create(workflow=workflow)
    recent = now - timedelta(seconds=settings.HOOK_INTERVAL_SECONDS / 2)
    claimed = (
        HookState.objects.filter(workflow=workflow)
        .filter(Q(checked_at__isnull=True) | Q(checked_at__lte=recent))
        .update(checked_at=now)
    )
    return claimed == 1


@shared_task
def check_workflow(workflow_id):
    """Poll the trigger of one workflow and queue its new events. Returns the number of events."""
    workflow = runnable_workflows().filter(pk=workflow_id).select_related("owner").first()
    if workflow is None:
        return 0
    trigger = workflow.nodes.filter(kind=Node.Kind.TRIGGER).first()
    node_type = get_node_type(trigger.service, trigger.action) if trigger else None
    if node_type is None:
        logger.warning("Workflow %s has no known trigger, it is not checked.", workflow_id)
        return 0
    if not _claim(workflow, timezone.now()):
        return 0

    hook_state = HookState.objects.get(workflow=workflow)
    try:
        events, state = node_type.poll(trigger.parameters, hook_state.data, workflow.owner)
    except Exception:
        # A failing service must not stop the other workflows. The state is kept: the same events are found again at the next check
        logger.warning("The trigger of workflow %s could not be checked.", workflow_id, exc_info=True)
        return 0

    # Saved before the events are queued: an event is never found twice by the hook, and once
    # queued it waits in the broker until a worker takes it, even if the worker is stopped now
    hook_state.data = state
    hook_state.save(update_fields=["data"])
    for event in events:
        run_event.delay(workflow.pk, event["id"], event["data"])
    return len(events)


# acks_late: the message leaves the broker only once the task ends, so a worker stopped before
# it finished gets the event again; handle_event then refuses to run it a second time
@shared_task(acks_late=True)
def run_event(workflow_id, event_id, data):
    """Run a workflow for one event. Returns the status of the execution, or None if it did not run."""
    workflow = runnable_workflows().filter(pk=workflow_id).select_related("owner").first()
    if workflow is None:
        return None
    execution = handle_event(workflow, event_id, data)
    return execution.status if execution else None
