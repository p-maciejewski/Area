import os

from celery import Celery

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

app = Celery("area_poc")
# Read every CELERY_* setting from the Django settings
app.config_from_object("django.conf:settings", namespace="CELERY")
# Find tasks.py in every installed Django app
app.autodiscover_tasks()
