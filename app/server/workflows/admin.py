from django.contrib import admin

from .models import Node, Workflow


class NodeInline(admin.TabularInline):
    model = Node
    extra = 0


@admin.register(Workflow)
class WorkflowAdmin(admin.ModelAdmin):
    list_display = ("name", "owner", "enabled", "updated_at")
    list_filter = ("enabled",)
    search_fields = ("name", "owner__email")
    inlines = (NodeInline,)
