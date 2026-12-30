from django.contrib import admin

from workflows.switch import SwitchAdminMixin

from .models import Service, ServiceSubscription


@admin.register(Service)
class ServiceAdmin(SwitchAdminMixin, admin.ModelAdmin):
    list_display = ("name", "enabled")
    readonly_fields = ("name",)

    def has_add_permission(self, request):
        # The services come from the code
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    def hook_filter(self, obj):
        return {"workflow__nodes__service": obj.name}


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
