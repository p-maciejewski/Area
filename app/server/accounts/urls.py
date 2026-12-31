from django.urls import path

from .views import (
    ChangeEmailView,
    ChangePasswordView,
    ConfirmEmailView,
    DeleteView,
    ExportView,
    LoginView,
    LogoutView,
    MeView,
    OAuthAuthorizeView,
    OAuthCallbackView,
    RegisterView,
    ResendConfirmationView,
)

urlpatterns = [
    path("register", RegisterView.as_view(), name="auth-register"),
    path("confirm", ConfirmEmailView.as_view(), name="auth-confirm"),
    path("confirm/resend", ResendConfirmationView.as_view(), name="auth-confirm-resend"),
    path("login", LoginView.as_view(), name="auth-login"),
    path("logout", LogoutView.as_view(), name="auth-logout"),
    path("me", MeView.as_view(), name="auth-me"),
    path("password", ChangePasswordView.as_view(), name="auth-password"),
    path("email", ChangeEmailView.as_view(), name="auth-email"),
    path("export", ExportView.as_view(), name="auth-export"),
    path("delete", DeleteView.as_view(), name="auth-delete"),
    path("oauth/<str:provider>/authorize", OAuthAuthorizeView.as_view(), name="oauth-authorize"),
    path("oauth/<str:provider>/callback", OAuthCallbackView.as_view(), name="oauth-callback"),
]