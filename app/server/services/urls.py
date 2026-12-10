from django.urls import path

from .views import SubscriptionAuthorizeView, SubscriptionCallbackView

urlpatterns = [
    path(
        "subscriptions/<str:service>/authorize",
        SubscriptionAuthorizeView.as_view(),
        name="subscription-authorize",
    ),
    path(
        "subscriptions/<str:service>/callback",
        SubscriptionCallbackView.as_view(),
        name="subscription-callback",
    ),
]
