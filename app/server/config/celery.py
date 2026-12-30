import logging
import os

from celery import Celery

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

app = Celery("config")

app.config_from_object("django.conf:settings", namespace="CELERY")

app.autodiscover_tasks()


def _hide_heartbeat(record):
    """Drop the INFO lines of the heartbeat, sent every few seconds. Its errors stay visible."""
    return record.levelno > logging.INFO or "health.tasks.heartbeat" not in record.getMessage()


# The loggers behind "Task ... received" and "Task ... succeeded"
for _name in ("celery.worker.strategy", "celery.app.trace"):
    logging.getLogger(_name).addFilter(_hide_heartbeat)
