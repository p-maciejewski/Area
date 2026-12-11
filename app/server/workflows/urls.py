from django.urls import path

from .views import NodeTypeListView

urlpatterns = [
    path("node-types", NodeTypeListView.as_view(), name="node-type-list"),
]
