from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand

from workflows.models import Workflow


class Command(BaseCommand):
    help = "Create a demo user and workflow, and print the workflow id"

    def handle(self, *args, **options):
        user, _ = get_user_model().objects.get_or_create(username="hook-demo")
        workflow, _ = Workflow.objects.get_or_create(owner=user, name="Hook demo")
        self.stdout.write(str(workflow.id))
