from django.contrib.auth import authenticate, get_user_model
from django.db import transaction
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.renderers import JSONRenderer
from rest_framework.response import Response
from rest_framework.views import APIView

from .confirmation import confirm, send_change_confirmation, send_confirmation
from .deletion import delete_account
from .export import export_account
from .oauth import OAuthError, build_authorization_url, complete_login
from .serializers import (
    AuthResponseSerializer,
    ChangeEmailSerializer,
    ChangePasswordSerializer,
    ConfirmEmailSerializer,
    DeleteSerializer,
    ErrorSerializer,
    LoginSerializer,
    OAuthAuthorizeResponseSerializer,
    OAuthCallbackSerializer,
    RegisterSerializer,
    ResendConfirmationSerializer,
    SettingsSerializer,
    UserSerializer,
)

User = get_user_model()


def _auth_response(user, status_code):
    token, _ = Token.objects.get_or_create(user=user)
    return Response({"token": token.key, "user": UserSerializer(user).data}, status=status_code)


class RegisterView(APIView):
    permission_classes = (AllowAny,)
    authentication_classes = ()

    @extend_schema(
        operation_id="register",
        tags=["auth"],
        auth=[],
        request=RegisterSerializer,
        responses={201: UserSerializer, 400: ErrorSerializer},
    )
    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        send_confirmation(user)
        # No token: the user logs in once the address is confirmed
        return Response(UserSerializer(user).data, status=status.HTTP_201_CREATED)


class ConfirmEmailView(APIView):
    permission_classes = (AllowAny,)
    authentication_classes = ()

    @extend_schema(
        operation_id="confirmEmail",
        tags=["auth"],
        auth=[],
        request=ConfirmEmailSerializer,
        responses={204: None, 400: ErrorSerializer},
    )
    def post(self, request):
        serializer = ConfirmEmailSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if not confirm(serializer.validated_data["token"]):
            return Response(
                {"detail": "This link is invalid or has expired."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(status=status.HTTP_204_NO_CONTENT)


class ResendConfirmationView(APIView):
    permission_classes = (AllowAny,)
    authentication_classes = ()

    @extend_schema(
        operation_id="resendConfirmation",
        tags=["auth"],
        auth=[],
        request=ResendConfirmationSerializer,
        responses={204: None, 400: ErrorSerializer},
    )
    def post(self, request):
        serializer = ResendConfirmationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].lower()
        user = User.objects.filter(email=email, email_verified=False, is_active=True).first()
        if user:
            send_confirmation(user)
        # Same answer in every case: it does not tell whether the account exists
        return Response(status=status.HTTP_204_NO_CONTENT)


class LoginView(APIView):
    permission_classes = (AllowAny,)
    authentication_classes = ()

    @extend_schema(
        operation_id="login",
        tags=["auth"],
        auth=[],
        request=LoginSerializer,
        responses={200: AuthResponseSerializer, 400: ErrorSerializer, 401: ErrorSerializer, 403: ErrorSerializer},
    )
    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = authenticate(
            request,
            email=serializer.validated_data["email"].lower(),
            password=serializer.validated_data["password"],
        )
        if user is None:
            # Same message for unknown email and wrong password
            return Response(
                {"detail": "Invalid email or password."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        if not user.email_verified:
            # Only reached with the right password, so this reveals nothing to a stranger
            return Response(
                {"detail": "Confirm your email address before logging in."},
                status=status.HTTP_403_FORBIDDEN,
            )
        return _auth_response(user, status.HTTP_200_OK)


class LogoutView(APIView):
    permission_classes = (IsAuthenticated,)

    @extend_schema(
        operation_id="logout",
        tags=["auth"],
        request=None,
        responses={204: None, 401: ErrorSerializer},
    )
    def post(self, request):
        # Delete the token so it cannot be used again
        Token.objects.filter(user=request.user).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeView(APIView):
    permission_classes = (IsAuthenticated,)

    @extend_schema(
        operation_id="me",
        tags=["auth"],
        responses={200: UserSerializer, 401: ErrorSerializer},
    )
    def get(self, request):
        return Response(UserSerializer(request.user).data)

    @extend_schema(
        operation_id="updateSettings",
        tags=["auth"],
        request=SettingsSerializer,
        responses={200: UserSerializer, 400: ErrorSerializer, 401: ErrorSerializer},
    )
    def patch(self, request):
        """Change the username, the theme, the text size or the language: only the fields sent."""
        serializer = SettingsSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        return Response(UserSerializer(serializer.save()).data)


def _refuse_password(user, password):
    """Return the answer that refuses the password of the user, or None if it is right.

    Asked again before a sensitive change, so a stolen token alone cannot take the account.
    """
    if not user.has_usable_password():
        message = "This account has no password: it logs in with Google or GitHub."
    elif not user.check_password(password):
        message = "Wrong password."
    else:
        return None
    return Response({"detail": message}, status=status.HTTP_403_FORBIDDEN)


class ChangePasswordView(APIView):
    permission_classes = (IsAuthenticated,)

    @extend_schema(
        operation_id="changePassword",
        tags=["auth"],
        request=ChangePasswordSerializer,
        responses={200: AuthResponseSerializer, 400: ErrorSerializer, 401: ErrorSerializer, 403: ErrorSerializer},
    )
    def post(self, request):
        """Change the password and log out every device. The answer holds the new token."""
        user = request.user
        serializer = ChangePasswordSerializer(data=request.data, context={"user": user})
        serializer.is_valid(raise_exception=True)
        refusal = _refuse_password(user, serializer.validated_data["current_password"])
        if refusal:
            return refusal
        with transaction.atomic():
            user.set_password(serializer.validated_data["new_password"])
            user.save(update_fields=["password"])
            # Whoever knew the old password may hold the old token
            Token.objects.filter(user=user).delete()
            return _auth_response(user, status.HTTP_200_OK)


class ChangeEmailView(APIView):
    permission_classes = (IsAuthenticated,)

    @extend_schema(
        operation_id="changeEmail",
        tags=["auth"],
        request=ChangeEmailSerializer,
        responses={
            204: None, 400: ErrorSerializer, 401: ErrorSerializer, 403: ErrorSerializer, 503: ErrorSerializer,
        },
    )
    def post(self, request):
        """Send a link to the new address. The account keeps the old one until it is opened."""
        serializer = ChangeEmailSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        refusal = _refuse_password(request.user, serializer.validated_data["password"])
        if refusal:
            return refusal
        if not send_change_confirmation(request.user, serializer.validated_data["email"]):
            return Response(
                {"detail": "The email could not be sent, please try again later."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        return Response(status=status.HTTP_204_NO_CONTENT)


class ExportView(APIView):
    permission_classes = (IsAuthenticated,)
    # Always a JSON file, never the HTML page of the API browser
    renderer_classes = (JSONRenderer,)

    @extend_schema(
        operation_id="exportAccount",
        tags=["auth"],
        responses={200: OpenApiTypes.OBJECT, 401: ErrorSerializer},
    )
    def get(self, request):
        """Everything AREA holds about the user, as a JSON file. No password or token inside."""
        return Response(
            export_account(request.user),
            headers={
                "Content-Disposition": 'attachment; filename="area-export.json"',
                "Cache-Control": "no-store",
            },
        )


class DeleteView(APIView):
    permission_classes = (IsAuthenticated,)

    @extend_schema(
        operation_id="delete",
        tags=["auth"],
        request=DeleteSerializer,
        responses={204: None, 400: ErrorSerializer, 401: ErrorSerializer, 403: ErrorSerializer},
    )
    def post(self, request):
        serializer = DeleteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        user = request.user

        # Confirm again so a stolen token alone cannot delete the account
        if user.has_usable_password():
            confirmed = user.check_password(data.get("password", ""))
            message = "Wrong password."
        else:
            confirmed = data.get("email", "").lower() == user.email.lower()
            message = "Type the email address of your account to confirm."
        if not confirmed:
            return Response({"detail": message}, status=status.HTTP_403_FORBIDDEN)

        delete_account(user)
        return Response(status=status.HTTP_204_NO_CONTENT)

class OAuthAuthorizeView(APIView):
    permission_classes = (AllowAny,)
    authentication_classes = ()

    @extend_schema(
        operation_id="oauthAuthorize",
        tags=["auth"],
        auth=[],
        parameters=[
            OpenApiParameter("redirect_uri", str, required=True, description="Client page that receives the code"),
        ],
        responses={200: OAuthAuthorizeResponseSerializer, 400: ErrorSerializer},
    )
    def get(self, request, provider):
        try:
            url, state = build_authorization_url(provider, request.query_params.get("redirect_uri", ""))
        except OAuthError as error:
            return Response({"detail": str(error)}, status=status.HTTP_400_BAD_REQUEST)
        return Response({"authorization_url": url, "state": state})


class OAuthCallbackView(APIView):
    permission_classes = (AllowAny,)
    authentication_classes = ()

    @extend_schema(
        operation_id="oauthCallback",
        tags=["auth"],
        auth=[],
        request=OAuthCallbackSerializer,
        responses={200: AuthResponseSerializer, 400: ErrorSerializer},
    )
    def post(self, request, provider):
        serializer = OAuthCallbackSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            user = complete_login(provider, **serializer.validated_data)
        except OAuthError as error:
            return Response({"detail": str(error)}, status=status.HTTP_400_BAD_REQUEST)
        return _auth_response(user, status.HTTP_200_OK)