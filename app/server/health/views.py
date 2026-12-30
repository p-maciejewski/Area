from drf_spectacular.utils import extend_schema
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .checks import run_checks
from .serializers import HealthSerializer


class HealthView(APIView):
    permission_classes = (AllowAny,)
    # Reading a token would query the database, which may be the failing dependency
    authentication_classes = ()

    @extend_schema(
        operation_id="health", tags=["health"], auth=[],
        responses={200: HealthSerializer, 503: HealthSerializer},
    )
    def get(self, request):
        status, dependencies = run_checks()
        return Response(
            {"status": status, "dependencies": dependencies},
            status=503 if status == "error" else 200,
            headers={"Cache-Control": "no-store"},
        )
