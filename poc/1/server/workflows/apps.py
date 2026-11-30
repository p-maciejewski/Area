from django.apps import AppConfig


class WorkflowsConfig(AppConfig):
    name = 'workflows'

    def ready(self):
        # Register the OpenAPI extension describing the bearer authentication
        from . import authentication  # noqa: F401
