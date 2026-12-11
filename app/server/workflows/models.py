from django.conf import settings
from django.db import models

# A node name, as written in {{ name.key }} references
NAME_PATTERN = r"[A-Za-z_][A-Za-z0-9_]*"


class Workflow(models.Model):
    """A trigger followed by reactions, with at most one condition that splits the chain in two."""

    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="workflows"
    )
    name = models.CharField(max_length=100)
    # Hooks only watch enabled workflows
    enabled = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name

    @property
    def edges(self):
        return Edge.objects.filter(source__workflow=self).select_related("source", "target")


class Node(models.Model):
    """One step of a workflow. Nodes are rows: a workflow has no maximum of reactions."""

    class Kind(models.TextChoices):
        TRIGGER = "trigger"
        CONDITION = "condition"
        REACTION = "reaction"

    workflow = models.ForeignKey(Workflow, on_delete=models.CASCADE, related_name="nodes")
    # Used by the following nodes to read what this one publishes: {{ name.key }}
    name = models.CharField(max_length=50)
    kind = models.CharField(max_length=10, choices=Kind)
    # Node type in the registry: an Action or REAction of a service, or a built-in node
    service = models.CharField(max_length=50)
    action = models.CharField(max_length=100)
    parameters = models.JSONField(default=dict, blank=True)

    class Meta:
        constraints = (
            models.UniqueConstraint(fields=("workflow", "name"), name="unique_node_name_per_workflow"),
        )

    def __str__(self):
        return f"{self.name} ({self.service}.{self.action})"


class Edge(models.Model):
    """Link from a node to the next one. Only the links leaving a condition carry a branch."""

    class Branch(models.TextChoices):
        NEXT = "", "next"
        TRUE = "true"
        FALSE = "false"

    source = models.ForeignKey(Node, on_delete=models.CASCADE, related_name="outgoing")
    target = models.ForeignKey(Node, on_delete=models.CASCADE, related_name="incoming")
    branch = models.CharField(max_length=5, choices=Branch, blank=True, default=Branch.NEXT)

    class Meta:
        constraints = (
            # Branches never merge: a node is reached from one node only
            models.UniqueConstraint(fields=("target",), name="unique_incoming_edge"),
            models.UniqueConstraint(fields=("source", "branch"), name="unique_branch_per_source"),
        )

    def __str__(self):
        return f"{self.source.name} -> {self.target.name}"


class HookState(models.Model):
    """What the hook of a workflow already saw, kept between two checks of the trigger."""

    workflow = models.OneToOneField(Workflow, on_delete=models.CASCADE, related_name="hook_state")
    data = models.JSONField(default=dict, blank=True)
    checked_at = models.DateTimeField(null=True, blank=True)


class ProcessedEvent(models.Model):
    """An event that already started the workflow. The constraint stops a second run, even with two workers."""

    workflow = models.ForeignKey(Workflow, on_delete=models.CASCADE, related_name="processed_events")
    # Id given by the service (issue id, message id...)
    event_id = models.CharField(max_length=255)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = (
            models.UniqueConstraint(fields=("workflow", "event_id"), name="unique_event_per_workflow"),
        )


class Execution(models.Model):
    """One run of a workflow, from its trigger to its last node."""

    class Status(models.TextChoices):
        RUNNING = "running"
        SUCCEEDED = "succeeded"
        FAILED = "failed"

    workflow = models.ForeignKey(Workflow, on_delete=models.CASCADE, related_name="executions")
    status = models.CharField(max_length=10, choices=Status, default=Status.RUNNING)
    started_at = models.DateTimeField(auto_now_add=True)
    finished_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ("-started_at",)


class ExecutionStep(models.Model):
    """What one node received and produced during an execution."""

    class Status(models.TextChoices):
        SUCCEEDED = "succeeded"
        FAILED = "failed"

    execution = models.ForeignKey(Execution, on_delete=models.CASCADE, related_name="steps")
    # Kept when the workflow is edited later and the node deleted
    node = models.ForeignKey(Node, on_delete=models.SET_NULL, null=True, blank=True)
    node_name = models.CharField(max_length=50)
    position = models.PositiveIntegerField()
    status = models.CharField(max_length=10, choices=Status)
    inputs = models.JSONField(default=dict, blank=True)
    outputs = models.JSONField(default=dict, blank=True)
    error = models.TextField(blank=True)
    started_at = models.DateTimeField()
    finished_at = models.DateTimeField()

    class Meta:
        ordering = ("position",)
        constraints = (
            models.UniqueConstraint(fields=("execution", "position"), name="unique_step_position"),
        )
