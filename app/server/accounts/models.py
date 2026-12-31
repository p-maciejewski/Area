from django.contrib.auth.models import AbstractUser
from django.db import models
from django.db.models.functions import Lower


class Theme(models.TextChoices):
    LIGHT = "light"
    DARK = "dark"
    # Follow the setting of the device
    SYSTEM = "system"


class TextSize(models.TextChoices):
    SMALL = "small"
    MEDIUM = "medium"
    LARGE = "large"


class Language(models.TextChoices):
    ENGLISH = "en"
    FRENCH = "fr"


class User(AbstractUser):
    email = models.EmailField(unique=True)
    # Proved with the link sent by email, or by the identity provider
    email_verified = models.BooleanField(default=False)

    # Preferences, applied by the clients
    theme = models.CharField(max_length=10, choices=Theme, default=Theme.SYSTEM)
    text_size = models.CharField(max_length=10, choices=TextSize, default=TextSize.MEDIUM)
    language = models.CharField(max_length=5, choices=Language, default=Language.ENGLISH)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ("username",)

    class Meta:
        constraints = (
            models.UniqueConstraint(
                Lower("email"), name="unique_lower_email"
            ),
        )

    def save(self, *args, **kwargs):
        self.email = self.email.lower()
        super().save(*args, **kwargs)

class ExternalIdentity(models.Model):
    """Link between a local account and an account at an identity provider."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="identities")
    provider = models.CharField(max_length=50)
    # Stable id given by the provider ("sub" for Google, numeric id for GitHub)
    subject = models.CharField(max_length=255)
    email = models.EmailField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = (
            models.UniqueConstraint(fields=("provider", "subject"), name="unique_external_identity"),
        )

    def __str__(self):
        # Not the subject: this text ends up in the audit of the admin
        return f"user {self.user_id} at {self.provider}"


class OAuthState(models.Model):
    """One login or subscription attempt: protects the callback (state) and the code exchange (PKCE)."""

    state = models.CharField(max_length=64, unique=True)
    provider = models.CharField(max_length=50)
    # Set for a service subscription: only this user can end it. Empty for a login.
    user = models.ForeignKey(User, null=True, blank=True, on_delete=models.CASCADE)
    code_verifier = models.CharField(max_length=128)
    # OIDC only: must come back unchanged inside the id_token (prevents replay)
    nonce = models.CharField(max_length=64, blank=True)
    redirect_uri = models.URLField()
    created_at = models.DateTimeField(auto_now_add=True)