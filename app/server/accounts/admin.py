from django.contrib import admin
from django.contrib.admin.models import LogEntry
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from django.contrib.auth.forms import UserChangeForm, UserCreationForm
from django.core.exceptions import PermissionDenied
from rest_framework.authtoken.models import TokenProxy

from workflows.models import HookState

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
class UserAdmin(BaseUserAdmin):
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

    def construct_change_message(self, request, form, formsets, add=False):
        # Django only logs the name of the field: say which way the switch went
        if not add and "is_active" in form.changed_data:
            message = "Enabled" if form.cleaned_data["is_active"] else "Disabled"
            others = [name for name in form.changed_data if name != "is_active"]
            return f"{message}, changed {', '.join(others)}" if others else message
        return super().construct_change_message(request, form, formsets, add)

    def save_model(self, request, obj, form, change):
        if change and obj.is_active and "is_active" in form.changed_data:
            # Events missed while the user was disabled are ignored, not replayed
            HookState.objects.filter(workflow__owner=obj).delete()
        super().save_model(request, obj, form, change)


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
