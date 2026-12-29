from django.apps import AppConfig
from django.db.models.signals import post_migrate


def add_missing_services(using, **kwargs):
    """Add a row for each service declared in the code, so a new one appears in the admin by itself."""
    from workflows.registry import NODE_TYPES

    from .models import Service
    from .oauth import SERVICES

    names = {node_type.service for node_type in NODE_TYPES.values() if node_type.kind != "condition"}
    Service.objects.using(using).bulk_create(
        [Service(name=name) for name in sorted(names | set(SERVICES))], ignore_conflicts=True
    )


class ServicesConfig(AppConfig):
    name = 'services'

    def ready(self):
        post_migrate.connect(add_missing_services, sender=self)
