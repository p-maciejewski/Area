import time

from drf_spectacular.utils import extend_schema
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.serializers import ErrorSerializer

from .registry import NODE_TYPES
from .serializers import AboutSerializer, NodeTypeSerializer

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
                service[section].append({"name": node_type.action, "description": node_type.description})
        return Response({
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
