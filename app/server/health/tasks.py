from celery import shared_task

from .checks import record_heartbeat


@shared_task(ignore_result=True)
def heartbeat():
    """Sent by beat and run by the worker: proves that scheduled hooks really run."""
    record_heartbeat()
