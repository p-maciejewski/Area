from django.contrib import admin

from .models import ServiceSubscription


@admin.register(ServiceSubscription)
class ServiceSubscriptionAdmin(admin.ModelAdmin):
    # Tokens are never shown, not even encrypted
    exclude = ("access_token", "refresh_token")
    readonly_fields = ("user", "service", "scope", "expires_at", "created_at", "updated_at")
    list_display = ("user", "service", "scope", "expires_at", "updated_at")
    list_filter = ("service",)
    search_fields = ("user__email",)

    def has_add_permission(self, request):
        # A subscription only comes from the OAuth2 flow of the user
        return False
