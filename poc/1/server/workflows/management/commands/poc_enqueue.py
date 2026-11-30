from django.core.management.base import BaseCommand

from workflows.tasks import process_hook_event


class Command(BaseCommand):
    help = "Send the same hook event several times to the Celery queue"

    def add_arguments(self, parser):
        parser.add_argument("workflow_id")
        parser.add_argument("event_id")
        parser.add_argument("--times", type=int, default=2)

    def handle(self, *args, **options):
        for _ in range(options["times"]):
            # delay() only puts the message in the broker; a worker will run it later
            process_hook_event.delay(options["workflow_id"], options["event_id"], {"source": "poc"})
        self.stdout.write(f"queued {options['times']} copies of {options['event_id']}")
