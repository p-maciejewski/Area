from django.contrib import admin

from workflows.models import HookState

from .models import Service, ServiceSubscription


@admin.register(Service)
class ServiceAdmin(admin.ModelAdmin):
    list_display = ("name", "enabled")
    readonly_fields = ("name",)

    def has_add_permission(self, request):
        # The services come from the code
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    def construct_change_message(self, request, form, formsets, add=False):
        # Django only logs the name of the field: say which way the switch went
        if "enabled" in form.changed_data:
            return "Enabled" if form.cleaned_data["enabled"] else "Disabled"
        return super().construct_change_message(request, form, formsets, add)

    def save_model(self, request, obj, form, change):
        if obj.enabled and "enabled" in form.changed_data:
            # Forget the hook states first: events missed while disabled are ignored, not replayed
            HookState.objects.filter(workflow__nodes__service=obj.name).delete()
        super().save_model(request, obj, form, change)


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
