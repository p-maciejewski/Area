from django.contrib import admin

from .models import Execution, ExecutionStep, Node, Workflow
from .switch import SwitchAdminMixin


class NodeInline(admin.TabularInline):
    # Read only: a change made here would skip the validation of the API
    model = Node
    extra = 0
    can_delete = False

    def has_add_permission(self, request, obj=None):
        return False

    def has_change_permission(self, request, obj=None):
        return False


@admin.register(Workflow)
class WorkflowAdmin(SwitchAdminMixin, admin.ModelAdmin):
    list_display = ("name", "owner", "enabled", "updated_at")
    list_filter = ("enabled",)
    search_fields = ("name", "owner__email")
    inlines = (NodeInline,)

    # Only the switch can be changed
    fields = ("name", "owner", "enabled", "created_at", "updated_at")
    readonly_fields = ("name", "owner", "created_at", "updated_at")

    def has_add_permission(self, request):
        return False

    def hook_filter(self, obj):
        return {"workflow": obj}


class ExecutionStepInline(admin.TabularInline):
    model = ExecutionStep
    extra = 0
    can_delete = False
    readonly_fields = (
        "position", "node_name", "status", "inputs", "outputs", "error", "started_at", "finished_at",
    )
    exclude = ("node",)

    def has_add_permission(self, request, obj=None):
        return False


@admin.register(Execution)
class ExecutionAdmin(admin.ModelAdmin):
    # The history is written by the engine only
    list_display = ("workflow", "status", "started_at", "finished_at")
    list_filter = ("status",)
    search_fields = ("workflow__name", "workflow__owner__email")
    readonly_fields = ("workflow", "status", "started_at", "finished_at")
    inlines = (ExecutionStepInline,)

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False
