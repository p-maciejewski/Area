"""Execution engine: runs a workflow once, from the event of its trigger to its last node.

- Nodes run in the order of the links. After the condition, only the branch matching its
  result runs.
  An empty branch ends the execution there, as a success.
- {{ node.key }} in a parameter is replaced by the value that node published. It is a text
  replacement only: nothing is ever evaluated, and a replaced value is not read again, so a
  published "{{ other.key }}" stays as it is.
- Missing value policy: a key missing from what a node published, or a null value, becomes
  an empty text. The step lists these references in inputs["missing"].
- Failure: the first node that fails stops the execution. The nodes after it do not run, and
  the reactions that already ran are not undone (a sent email cannot be unsent).
- History: every node that ran gives one step with what it received and produced.
- Deduplication: handle_event records the event before running, so an event starts a workflow
  at most once, even with two workers. If the worker stops during the run, the event is not
  run again: repeating reactions that already ran (an email) is worse than missing the rest.
"""

import json
from collections import defaultdict

from django.db import IntegrityError, transaction
from django.utils import timezone

from .models import Execution, ExecutionStep, Node, ProcessedEvent
from .registry import get_node_type
from .validation import REFERENCE


def _as_text(value):
    if isinstance(value, str):
        return value
    # JSON spelling, so a condition result reads true / false
    return json.dumps(value)


def substitute(parameters, published):
    """Return (parameters with references replaced, references that had no value)."""
    missing = []

    def replace(match):
        node, key = match.groups()
        value = published.get(node, {}).get(key)
        if value is None:
            missing.append(match.group(0))
            return ""
        return _as_text(value)

    values = {name: REFERENCE.sub(replace, text) for name, text in parameters.items()}
    return values, missing


def _run_node(node, parameters, user):
    node_type = get_node_type(node.service, node.action)
    if node_type is None:
        raise LookupError(f"The node type {node.service}.{node.action} no longer exists.")
    outputs = node_type.run(parameters, user)
    if not isinstance(outputs, dict):
        raise TypeError(f"{node.service}.{node.action} must publish an object, not {type(outputs).__name__}.")
    return outputs


def execute(workflow, event_data):
    """Run the workflow for one event of its trigger and return the Execution."""
    nodes = {node.name: node for node in workflow.nodes.all()}
    links = defaultdict(dict)
    for edge in workflow.edges:
        links[edge.source.name][edge.branch] = edge.target.name
    trigger = next(node for node in nodes.values() if node.kind == Node.Kind.TRIGGER)

    execution = Execution.objects.create(workflow=workflow)
    now = timezone.now()
    # The trigger already ran: its step records the event that started the execution
    ExecutionStep.objects.create(
        execution=execution, node=trigger, node_name=trigger.name, position=0,
        status=ExecutionStep.Status.SUCCEEDED, outputs=event_data, started_at=now, finished_at=now,
    )
    published = {trigger.name: event_data}
    status = Execution.Status.SUCCEEDED
    position = 0
    name = links[trigger.name].get("")
    while name:
        node = nodes[name]
        position += 1
        step = ExecutionStep(
            execution=execution, node=node, node_name=name, position=position, started_at=timezone.now()
        )
        parameters, missing = substitute(node.parameters, published)
        step.inputs = {"parameters": parameters, **({"missing": missing} if missing else {})}
        try:
            step.outputs = _run_node(node, parameters, workflow.owner)
            step.status = ExecutionStep.Status.SUCCEEDED
        except Exception as error:  # noqa: BLE001 - a failing node is recorded in the history, never raised
            step.status = ExecutionStep.Status.FAILED
            step.error = str(error) or type(error).__name__
        step.finished_at = timezone.now()
        # Saved at once: what already ran stays in the history even if the worker stops
        step.save()
        if step.status == ExecutionStep.Status.FAILED:
            status = Execution.Status.FAILED
            break
        published[name] = step.outputs
        branch = ("true" if step.outputs.get("result") else "false") if node.kind == Node.Kind.CONDITION else ""
        name = links[name].get(branch)

    execution.status = status
    execution.finished_at = timezone.now()
    execution.save()
    return execution


def handle_event(workflow, event_id, data):
    """Entry point of the hooks: run the workflow for this event, once.

    Returns the Execution, or None when this event already started the workflow.
    """
    try:
        with transaction.atomic():
            ProcessedEvent.objects.create(workflow=workflow, event_id=event_id)
    except IntegrityError:
        return None
    return execute(workflow, data)
