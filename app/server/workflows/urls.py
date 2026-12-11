from django.urls import path

from .views import (
    ExecutionListView,
    NodeTypeListView,
    WorkflowDetailView,
    WorkflowListView,
)

urlpatterns = [
    path("node-types", NodeTypeListView.as_view(), name="node-type-list"),
    path("workflows", WorkflowListView.as_view(), name="workflow-list"),
    path("workflows/<int:pk>", WorkflowDetailView.as_view(), name="workflow-detail"),
    path("workflows/<int:pk>/executions", ExecutionListView.as_view(), name="workflow-executions"),
]
