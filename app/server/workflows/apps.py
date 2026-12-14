from django.apps import AppConfig
from django.utils.module_loading import autodiscover_modules


class WorkflowsConfig(AppConfig):
    name = 'workflows'

    def ready(self):
        # Register the node types declared in the nodes.py of every installed app
        autodiscover_modules("nodes")
