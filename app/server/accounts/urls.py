from django.urls import path

from .views import (
    DeleteView,
    LoginView,
    LogoutView,
    MeView,
    OAuthAuthorizeView,
    OAuthCallbackView,
    RegisterView,
)

urlpatterns = [
    path("register", RegisterView.as_view(), name="auth-register"),
    path("login", LoginView.as_view(), name="auth-login"),
    path("logout", LogoutView.as_view(), name="auth-logout"),
    path("me", MeView.as_view(), name="auth-me"),
    path("delete", DeleteView.as_view(), name="auth-delete"),
    path("oauth/<str:provider>/authorize", OAuthAuthorizeView.as_view(), name="oauth-authorize"),
    path("oauth/<str:provider>/callback", OAuthCallbackView.as_view(), name="oauth-callback"),
]