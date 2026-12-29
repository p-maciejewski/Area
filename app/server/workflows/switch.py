"""On/off switch of the admin pages: users, services and workflows."""

from django.contrib import admin, messages
from django.db import transaction

from .models import HookState


class SwitchAdminMixin:
    """Adds the actions "Enable" and "Disable" to the list, and logs which way the switch went."""

    # Boolean field of the model that turns the object on or off
    switch = "enabled"
    actions = ("enable_selected", "disable_selected")

    def hook_filter(self, obj):
        """Filter of the hook states of the workflows that this object stops."""
        raise NotImplementedError

    def _forget_missed_events(self, obj):
        # Without a state, the next check starts from now: events missed while disabled are ignored
        HookState.objects.filter(**self.hook_filter(obj)).delete()

    def construct_change_message(self, request, form, formsets, add=False):
        # Django only logs the name of the field, not its new value
        if add or self.switch not in form.changed_data:
            return super().construct_change_message(request, form, formsets, add)
        message = "Enabled" if form.cleaned_data[self.switch] else "Disabled"
        others = [name for name in form.changed_data if name != self.switch]
        return f"{message}, changed {', '.join(others)}" if others else message

    def save_model(self, request, obj, form, change):
        if change and self.switch in form.changed_data and getattr(obj, self.switch):
            self._forget_missed_events(obj)
        super().save_model(request, obj, form, change)

    def _switch_selected(self, request, queryset, value):
        message = "Enabled" if value else "Disabled"
        count = 0
        for obj in queryset.filter(**{self.switch: not value}):
            if obj == request.user:
                self.message_user(request, "You cannot disable your own account.", messages.WARNING)
                continue
            # One by one, not queryset.update(): each change has its line in the audit
            with transaction.atomic():
                if value:
                    self._forget_missed_events(obj)
                setattr(obj, self.switch, value)
                obj.save(update_fields=[self.switch])
                self.log_change(request, obj, message)
            count += 1
        self.message_user(request, f"{message}: {count}.")

    @admin.action(description="Enable selected %(verbose_name_plural)s", permissions=["change"])
    def enable_selected(self, request, queryset):
        self._switch_selected(request, queryset, True)

    @admin.action(description="Disable selected %(verbose_name_plural)s", permissions=["change"])
    def disable_selected(self, request, queryset):
        self._switch_selected(request, queryset, False)
