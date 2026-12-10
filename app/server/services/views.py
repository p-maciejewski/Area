from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.oauth import OAuthError
from accounts.serializers import (
    ErrorSerializer,
    OAuthAuthorizeResponseSerializer,
    OAuthCallbackSerializer,
)

from .oauth import build_authorization_url, subscribe
from .serializers import SubscriptionSerializer


class SubscriptionAuthorizeView(APIView):
    @extend_schema(
        operation_id="subscriptionAuthorize",
        tags=["subscriptions"],
        parameters=[
            OpenApiParameter("redirect_uri", str, required=True, description="Client page that receives the code"),
        ],
        responses={200: OAuthAuthorizeResponseSerializer, 400: ErrorSerializer, 401: ErrorSerializer},
    )
    def get(self, request, service):
        try:
            url, state = build_authorization_url(
                request.user, service, request.query_params.get("redirect_uri", "")
            )
        except OAuthError as error:
            return Response({"detail": str(error)}, status=status.HTTP_400_BAD_REQUEST)
        return Response({"authorization_url": url, "state": state})


class SubscriptionCallbackView(APIView):
    @extend_schema(
        operation_id="subscriptionCallback",
        tags=["subscriptions"],
        request=OAuthCallbackSerializer,
        responses={201: SubscriptionSerializer, 400: ErrorSerializer, 401: ErrorSerializer},
    )
    def post(self, request, service):
        serializer = OAuthCallbackSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            subscription = subscribe(request.user, service, **serializer.validated_data)
        except OAuthError as error:
            return Response({"detail": str(error)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(SubscriptionSerializer(subscription).data, status=status.HTTP_201_CREATED)
