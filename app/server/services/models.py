from django.conf import settings
from django.db import models

from .fields import EncryptedTextField


class Service(models.Model):
    """Switch of a service, changed in the admin. One row per service, added after each migrate."""

    name = models.CharField(max_length=50, unique=True)
    # A disabled service stops every workflow that uses it and refuses new subscriptions
    enabled = models.BooleanField(default=True)

    class Meta:
        ordering = ("name",)

    def __str__(self):
        return self.name


class ServiceSubscription(models.Model):
    """Delegated access to the user's account at a service, used by hooks while the user is away."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="subscriptions"
    )
    service = models.CharField(max_length=50)
    access_token = EncryptedTextField()
    # Empty when the provider gives none (GitHub OAuth App tokens never expire)
    refresh_token = EncryptedTextField(blank=True)
    # None when the access token has no expiry
    expires_at = models.DateTimeField(null=True, blank=True)
    scope = models.CharField(max_length=500, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = (
            models.UniqueConstraint(fields=("user", "service"), name="unique_subscription_per_service"),
        )

    def __str__(self):
        # Neither the tokens nor the email: this text ends up in the logs and in the audit of the admin
        return f"user {self.user_id} -> {self.service}"
