from django.core.management.base import BaseCommand

from workflows.models import Execution, ProcessedEvent


class Command(BaseCommand):
    help = "Print how many events and executions exist for a workflow"

    def add_arguments(self, parser):
        parser.add_argument("workflow_id")

    def handle(self, *args, **options):
        events = ProcessedEvent.objects.filter(workflow_id=options["workflow_id"]).count()
        executions = Execution.objects.filter(workflow_id=options["workflow_id"]).count()
        self.stdout.write(f"processed_events={events} executions={executions}")
