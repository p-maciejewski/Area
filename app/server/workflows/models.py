from django.conf import settings
from django.db import models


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
