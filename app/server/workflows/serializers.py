from django.db import transaction
from rest_framework import serializers

from .models import (
    NAME_PATTERN,
    Edge,
    Execution,
    ExecutionStep,
    HookState,
    Node,
    Workflow,
)
from .registry import get_node_type
from .validation import validate_workflow


class NodeTypeSerializer(serializers.Serializer):
    service = serializers.CharField()
    action = serializers.CharField()
    kind = serializers.ChoiceField(choices=Node.Kind.choices)
    description = serializers.CharField()
    parameters = serializers.DictField(child=serializers.CharField(), help_text="Name -> description")
    publishes = serializers.DictField(child=serializers.CharField(), help_text="Key -> description")
    needs_subscription = serializers.BooleanField()


# about.json: generated from the registry, described in the README
class AboutNodeSerializer(serializers.Serializer):
    name = serializers.CharField()
    description = serializers.CharField()
    parameters = serializers.DictField(child=serializers.CharField(), help_text="Name -> description")


class AboutServiceSerializer(serializers.Serializer):
    name = serializers.CharField()
    actions = AboutNodeSerializer(many=True)
    reactions = AboutNodeSerializer(many=True)


class AboutServerSerializer(serializers.Serializer):
    current_time = serializers.IntegerField(help_text="Unix time, in seconds")
    services = AboutServiceSerializer(many=True)


class AboutClientSerializer(serializers.Serializer):
    host = serializers.CharField()


class AboutSerializer(serializers.Serializer):
    version = serializers.IntegerField(help_text="Raised when a field is renamed or removed; a new field keeps it")
    client = AboutClientSerializer()
    server = AboutServerSerializer()


class NodeSerializer(serializers.ModelSerializer):
    name = serializers.RegexField(
        rf"^{NAME_PATTERN}$",
        max_length=50,
        error_messages={"invalid": "Use letters, digits and _ only, not starting with a digit."},
    )

    class Meta:
        model = Node
        fields = ("name", "kind", "service", "action", "parameters")
        # Given by the node type
        read_only_fields = ("kind",)

    def validate_parameters(self, parameters):
        if not isinstance(parameters, dict) or not all(isinstance(value, str) for value in parameters.values()):
            raise serializers.ValidationError("Parameters must be an object whose values are texts.")
        return parameters

    def validate(self, data):
        node_type = get_node_type(data["service"], data["action"])
        if node_type is None:
            raise serializers.ValidationError(f"Unknown node type {data['service']}.{data['action']}.")
        data["kind"] = node_type.kind
        return data


class EdgeSerializer(serializers.Serializer):
    # Nodes are named: the client does not know their ids before the workflow is saved
    source = serializers.CharField(source="source.name")
    target = serializers.CharField(source="target.name")
    branch = serializers.ChoiceField(
        choices=Edge.Branch.choices, allow_blank=True, default=Edge.Branch.NEXT,
        help_text="Empty, or true / false for the links leaving a condition",
    )


class WorkflowSerializer(serializers.ModelSerializer):
    nodes = NodeSerializer(many=True)
    edges = EdgeSerializer(many=True)

    class Meta:
        model = Workflow
        fields = ("id", "name", "enabled", "nodes", "edges", "created_at", "updated_at")
        read_only_fields = ("id", "created_at", "updated_at")

    def validate(self, data):
        if ("nodes" in data) != ("edges" in data):
            raise serializers.ValidationError("Send nodes and edges together.")
        if "nodes" in data:
            names = [node["name"] for node in data["nodes"]]
            duplicates = sorted({name for name in names if names.count(name) > 1})
            if duplicates:
                raise serializers.ValidationError(f"Node names must be unique: {', '.join(duplicates)}.")
            for edge in data["edges"]:
                for end in (edge["source"]["name"], edge["target"]["name"]):
                    if end not in names:
                        raise serializers.ValidationError(f"A link uses the unknown node {end!r}.")
            errors = validate_workflow(
                data["nodes"],
                [(edge["source"]["name"], edge["target"]["name"], edge["branch"]) for edge in data["edges"]],
            )
            if errors:
                raise serializers.ValidationError(errors)
        return data

    @transaction.atomic
    def create(self, validated_data):
        nodes, edges = validated_data.pop("nodes"), validated_data.pop("edges")
        workflow = Workflow.objects.create(**validated_data)
        _save_graph(workflow, nodes, edges)
        return workflow

    @transaction.atomic
    def update(self, workflow, validated_data):
        nodes, edges = validated_data.pop("nodes", None), validated_data.pop("edges", None)
        if nodes is not None or (validated_data.get("enabled") and not workflow.enabled):
            # The hook starts over: a new trigger, or the events that came while the workflow
            # was disabled, must not start it
            HookState.objects.filter(workflow=workflow).delete()
        for field, value in validated_data.items():
            setattr(workflow, field, value)
        workflow.save()
        if nodes is not None:
            # Replaced as a whole: past executions keep the node names in their steps
            workflow.nodes.all().delete()
            _save_graph(workflow, nodes, edges)
        return workflow


def _save_graph(workflow, nodes, edges):
    saved = {node["name"]: Node.objects.create(workflow=workflow, **node) for node in nodes}
    Edge.objects.bulk_create(
        Edge(source=saved[edge["source"]["name"]], target=saved[edge["target"]["name"]], branch=edge["branch"])
        for edge in edges
    )


class ExecutionStepSerializer(serializers.ModelSerializer):
    class Meta:
        model = ExecutionStep
        fields = ("position", "node_name", "status", "inputs", "outputs", "error", "started_at", "finished_at")


class ExecutionSerializer(serializers.ModelSerializer):
    steps = ExecutionStepSerializer(many=True)

    class Meta:
        model = Execution
        fields = ("id", "status", "started_at", "finished_at", "steps")
