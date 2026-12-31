from django.contrib import admin
from django.contrib.admin.models import LogEntry
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from django.contrib.auth.forms import UserChangeForm, UserCreationForm
from django.core.exceptions import PermissionDenied
from rest_framework.authtoken.models import TokenProxy

from workflows.switch import SwitchAdminMixin

from .deletion import delete_account
from .models import ExternalIdentity, User

# This page shows the login token of every user: an administrator could act as any of them
admin.site.unregister(TokenProxy)


class AccountCreationForm(UserCreationForm):
    class Meta(UserCreationForm.Meta):
        model = User
        fields = ("email", "username")


class AccountChangeForm(UserChangeForm):
    class Meta(UserChangeForm.Meta):
        model = User


@admin.register(User)
class UserAdmin(SwitchAdminMixin, BaseUserAdmin):
    switch = "is_active"
    form = AccountChangeForm
    add_form = AccountCreationForm
    list_display = ("email", "username", "email_verified", "is_active", "is_staff", "date_joined")
    search_fields = ("email", "username")
    ordering = ("email",)
    # No password field, and the email is read only: changing either one would open the account
    fieldsets = (
        (None, {"fields": ("email", "username", "email_verified")}),
        ("Permissions", {"fields": ("is_active", "is_staff", "is_superuser", "groups", "user_permissions")}),
        ("Dates", {"fields": ("last_login", "date_joined")}),
    )
    add_fieldsets = (
        (None, {"fields": ("email", "username", "password1", "password2")}),
    )

    def get_readonly_fields(self, request, obj=None):
        return ("email", "last_login", "date_joined") if obj else ()

    def user_change_password(self, request, id, form_url=""):
        # Administrators change their own password at /admin/password_change/
        raise PermissionDenied

    def hook_filter(self, obj):
        return {"workflow__owner": obj}

    # Called after Django wrote the deletion in the audit, so that line is anonymized too
    def delete_model(self, request, obj):
        delete_account(obj)

    def delete_queryset(self, request, queryset):
        for user in queryset:
            delete_account(user)


@admin.register(ExternalIdentity)
class ExternalIdentityAdmin(admin.ModelAdmin):
    list_display = ("user", "provider", "subject", "email", "created_at")
    list_filter = ("provider",)
    search_fields = ("user__email", "email", "subject")

    # Read only: linking another identity to a user would open their account
    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False


@admin.register(LogEntry)
class LogEntryAdmin(admin.ModelAdmin):
    """Audit of the changes made in the admin: who, when, what. Read only."""

    list_display = ("action_time", "user", "action_flag", "content_type", "object_repr", "get_change_message")
    list_filter = ("action_flag", "content_type")
    search_fields = ("user__email", "object_repr")

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
