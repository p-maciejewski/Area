from django.urls import path

from .views import (
    SubscriptionAuthorizeView,
    SubscriptionCallbackView,
    SubscriptionDetailView,
    SubscriptionListView,
)

urlpatterns = [
    path("subscriptions", SubscriptionListView.as_view(), name="subscription-list"),
    path("subscriptions/<str:service>", SubscriptionDetailView.as_view(), name="subscription-detail"),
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
