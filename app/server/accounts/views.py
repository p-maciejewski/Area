from django.contrib.auth import authenticate
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .serializers import (
    AuthResponseSerializer,
    DeleteSerializer,
    ErrorSerializer,
    LoginSerializer,
    RegisterSerializer,
    UserSerializer,
)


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
        responses={201: AuthResponseSerializer, 400: ErrorSerializer},
    )
    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return _auth_response(user, status.HTTP_201_CREATED)


class LoginView(APIView):
    permission_classes = (AllowAny,)
    authentication_classes = ()

    @extend_schema(
        operation_id="login",
        tags=["auth"],
        auth=[],
        request=LoginSerializer,
        responses={200: AuthResponseSerializer, 400: ErrorSerializer, 401: ErrorSerializer},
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
        # Ask for the password again so a stolen token cannot delete the account
        if not request.user.check_password(serializer.validated_data["password"]):
            return Response(
                {"detail": "Wrong password."},
                status=status.HTTP_403_FORBIDDEN,
            )
        # Cascades to the token and to every object owned by the user
        request.user.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)