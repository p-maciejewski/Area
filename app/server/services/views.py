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

from .models import ServiceSubscription
from .oauth import build_authorization_url, subscribe, unsubscribe
from .serializers import SubscriptionSerializer


class SubscriptionListView(APIView):
    @extend_schema(
        operation_id="subscriptionList",
        tags=["subscriptions"],
        responses={200: SubscriptionSerializer(many=True), 401: ErrorSerializer},
    )
    def get(self, request):
        subscriptions = request.user.subscriptions.order_by("service")
        return Response(SubscriptionSerializer(subscriptions, many=True).data)


class SubscriptionDetailView(APIView):
    @extend_schema(
        operation_id="subscriptionDelete",
        tags=["subscriptions"],
        responses={204: None, 401: ErrorSerializer, 404: ErrorSerializer},
    )
    def delete(self, request, service):
        subscription = ServiceSubscription.objects.filter(user=request.user, service=service).first()
        if subscription is None:
            return Response({"detail": "No subscription to this service."}, status=status.HTTP_404_NOT_FOUND)
        unsubscribe(subscription)
        return Response(status=status.HTTP_204_NO_CONTENT)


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
