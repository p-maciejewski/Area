"""Copy of everything AREA holds about a user (SEC-GDPR), as one JSON document.

The fields are listed one by one, so a new column is never exported by accident.
test_gdpr.py fails until a new column is either exported or listed in NOT_EXPORTED.
"""

from django.contrib.admin.models import LogEntry
from django.contrib.contenttypes.models import ContentType
from django.db.models import Prefetch
from django.utils import timezone

from workflows.models import Edge, ExecutionStep

FORMAT_VERSION = 1

ACCOUNT = (
    "id", "email", "username", "first_name", "last_name", "email_verified", "is_active", "is_staff",
    "is_superuser", "date_joined", "last_login", "theme", "text_size", "language",
)
IDENTITY = ("provider", "subject", "email", "created_at")
SUBSCRIPTION = ("service", "scope", "expires_at", "created_at", "updated_at")
WORKFLOW = ("id", "name", "enabled", "created_at", "updated_at")
NODE = ("name", "kind", "service", "action", "parameters")
HOOK_STATE = ("data", "checked_at")
PROCESSED_EVENT = ("event_id", "created_at")
EXECUTION = ("id", "status", "started_at", "finished_at")
STEP = ("position", "node_name", "status", "inputs", "outputs", "error", "started_at", "finished_at")

# Secrets that would open the account or a service to whoever finds the file
NOT_EXPORTED = {"password", "access_token", "refresh_token"}


def _row(obj, fields):
    return {field: getattr(obj, field) for field in fields}


def _workflow(workflow):
    hook_state = getattr(workflow, "hook_state", None)
    return {
        **_row(workflow, WORKFLOW),
        "nodes": [_row(node, NODE) for node in workflow.nodes.all()],
        "edges": [
            {"source": edge.source.name, "target": edge.target.name, "branch": edge.branch}
            for node in workflow.nodes.all()
            for edge in node.outgoing.all()
        ],
        "hook_state": _row(hook_state, HOOK_STATE) if hook_state else None,
        "processed_events": [_row(event, PROCESSED_EVENT) for event in workflow.processed_events.all()],
        "executions": [
            {**_row(execution, EXECUTION), "steps": [_row(step, STEP) for step in execution.steps.all()]}
            for execution in workflow.executions.all()
        ],
    }


def export_account(user):
    workflows = user.workflows.order_by("pk").select_related("hook_state").prefetch_related(
        "nodes",
        Prefetch("nodes__outgoing", Edge.objects.select_related("source", "target")),
        "processed_events",
        "executions",
        Prefetch("executions__steps", ExecutionStep.objects.order_by("position")),
    )
    admin_actions = LogEntry.objects.filter(
        content_type=ContentType.objects.get_for_model(user), object_id=str(user.pk)
    ).order_by("action_time")
    return {
        "format_version": FORMAT_VERSION,
        "exported_at": timezone.now(),
        "account": {**_row(user, ACCOUNT), "has_password": user.has_usable_password()},
        "identities": [_row(identity, IDENTITY) for identity in user.identities.order_by("pk")],
        # values(): the tokens are not even read from the database
        "subscriptions": list(user.subscriptions.order_by("service").values(*SUBSCRIPTION)),
        "workflows": [_workflow(workflow) for workflow in workflows],
        # What administrators did to the account, without naming them
        "admin_actions": [
            {"date": entry.action_time, "action": entry.get_change_message()} for entry in admin_actions
        ],
    }
