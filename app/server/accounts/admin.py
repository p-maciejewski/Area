from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from django.contrib.auth.forms import UserChangeForm, UserCreationForm

from .models import ExternalIdentity, User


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
    fieldsets = (*BaseUserAdmin.fieldsets, ("Email", {"fields": ("email_verified",)}))
    add_fieldsets = (
        (None, {"fields": ("email", "username", "password1", "password2")}),
    )

@admin.register(ExternalIdentity)
class ExternalIdentityAdmin(admin.ModelAdmin):
    list_display = ("user", "provider", "subject", "email", "created_at")
    list_filter = ("provider",)
    search_fields = ("user__email", "email", "subject")