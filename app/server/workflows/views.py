import time

from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import generics
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.serializers import ErrorSerializer

from .models import Workflow
from .registry import NODE_TYPES
from .serializers import (
    AboutSerializer,
    ExecutionSerializer,
    NodeTypeSerializer,
    WorkflowSerializer,
)

# Version of the about.json format: raise it when a field is renamed or removed
ABOUT_VERSION = 1
# Where each kind of node appears in about.json. Conditions belong to the engine: not listed.
ABOUT_SECTIONS = {"trigger": "actions", "reaction": "reactions"}


def _sorted_node_types():
    return sorted(NODE_TYPES.values(), key=lambda node_type: (node_type.service, node_type.action))


class AboutView(APIView):
    permission_classes = (AllowAny,)
    authentication_classes = ()

    @extend_schema(operation_id="about", tags=["about"], auth=[], responses={200: AboutSerializer})
    def get(self, request):
        services = {}
        for node_type in _sorted_node_types():
            section = ABOUT_SECTIONS.get(node_type.kind)
            if section:
                service = services.setdefault(
                    node_type.service, {"name": node_type.service, "actions": [], "reactions": []}
                )
                service[section].append({
                    "name": node_type.action,
                    "description": node_type.description,
                    "parameters": node_type.parameters,
                })
        return Response({
            "version": ABOUT_VERSION,
            "client": {"host": request.META.get("REMOTE_ADDR", "")},
            "server": {"current_time": int(time.time()), "services": list(services.values())},
        })


class NodeTypeListView(APIView):
    @extend_schema(
        operation_id="nodeTypeList",
        tags=["workflows"],
        responses={200: NodeTypeSerializer(many=True), 401: ErrorSerializer},
    )
    def get(self, request):
        return Response(NodeTypeSerializer(_sorted_node_types(), many=True).data)


def _schema(operation_id, *codes):
    return extend_schema(
        operation_id=operation_id,
        tags=["workflows"],
        responses={**{code: WorkflowSerializer for code in codes}, 400: ErrorSerializer, 401: ErrorSerializer, 404: ErrorSerializer},
    )


class OwnWorkflowsMixin:
    serializer_class = WorkflowSerializer

    def get_queryset(self):
        # Another user's workflow answers 404, as if it did not exist
        return Workflow.objects.filter(owner_id=self.request.user.id).prefetch_related("nodes").order_by("-updated_at")


@extend_schema_view(
    get=extend_schema(
        operation_id="workflowList", tags=["workflows"],
        responses={200: WorkflowSerializer(many=True), 401: ErrorSerializer},
    ),
    post=_schema("workflowCreate", 201),
)
class WorkflowListView(OwnWorkflowsMixin, generics.ListCreateAPIView):
    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)


@extend_schema_view(
    get=_schema("workflowRetrieve", 200),
    put=_schema("workflowUpdate", 200),
    patch=_schema("workflowPartialUpdate", 200),
    delete=extend_schema(
        operation_id="workflowDelete", tags=["workflows"],
        responses={204: None, 401: ErrorSerializer, 404: ErrorSerializer},
    ),
)
class WorkflowDetailView(OwnWorkflowsMixin, generics.RetrieveUpdateDestroyAPIView):
    pass


# shortcut: only the latest runs, without pagination; add pagination when clients need older ones
HISTORY_LENGTH = 50


class ExecutionListView(APIView):
    @extend_schema(
        operation_id="workflowExecutions",
        tags=["workflows"],
        responses={200: ExecutionSerializer(many=True), 401: ErrorSerializer, 404: ErrorSerializer},
    )
    def get(self, request, pk):
        workflow = get_object_or_404(Workflow, pk=pk, owner_id=request.user.id)
        executions = workflow.executions.prefetch_related("steps")[:HISTORY_LENGTH]
        return Response(ExecutionSerializer(executions, many=True).data)
