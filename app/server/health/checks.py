"""Health checks: one function per dependency, all run in parallel under one deadline.

A check returns normally when the dependency works and raises otherwise. The error is only
logged by its class name: messages can hold a host, a user or a connection string.
"""

import logging
import time
from concurrent.futures import ThreadPoolExecutor, wait

import redis
import requests
from django.conf import settings
from django.db import connection
from redis.backoff import NoBackoff
from redis.retry import Retry

from config.celery import app as celery_app

logger = logging.getLogger(__name__)

# The endpoint must answer within one second, so every check shares this deadline
DEADLINE = 0.8
# Timeout of a single network call, so that an abandoned thread ends soon after the deadline
CALL_TIMEOUT = 0.6

HEARTBEAT_KEY = "area:health:heartbeat"
# Three missed beats (one every HEARTBEAT_INTERVAL_SECONDS) mean that the hooks are stopped
HEARTBEAT_TTL = 3 * settings.HEARTBEAT_INTERVAL_SECONDS

# Providers are external: remember the last success to avoid calling them on every request
PROVIDER_CACHE_SECONDS = 30
PROVIDER_URLS = {
    "google": "https://accounts.google.com/.well-known/openid-configuration",
    "github": "https://github.com/login/oauth/authorize",
}
_provider_ok_until = {}


def _redis():
    return redis.Redis.from_url(
        settings.CELERY_BROKER_URL,
        socket_connect_timeout=CALL_TIMEOUT,
        socket_timeout=CALL_TIMEOUT,
        # The client retries by default, which would exceed the deadline
        retry=Retry(NoBackoff(), 0),
    )


def record_heartbeat():
    with _redis() as client:
        client.set(HEARTBEAT_KEY, "1", ex=HEARTBEAT_TTL)


def check_database():
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
    finally:
        # This runs in its own thread: Django would never close this connection
        connection.close()


def check_redis():
    with _redis() as client:
        client.ping()


def check_worker():
    # Celery retries for a long time when the broker is down: fail early instead
    check_redis()
    if not celery_app.control.ping(timeout=CALL_TIMEOUT, limit=1):
        raise RuntimeError("no worker answered")


def check_scheduler():
    with _redis() as client:
        if not client.exists(HEARTBEAT_KEY):
            raise RuntimeError("no recent heartbeat")


def check_provider(name):
    if time.monotonic() < _provider_ok_until.get(name, 0):
        return
    response = requests.head(PROVIDER_URLS[name], timeout=CALL_TIMEOUT, allow_redirects=False)
    # Any answer below 500 proves that the provider is up
    if response.status_code >= 500:
        raise RuntimeError("provider error")
    _provider_ok_until[name] = time.monotonic() + PROVIDER_CACHE_SECONDS


# name: (check, required). A required dependency that fails makes the endpoint answer 503.
CHECKS = {
    "database": (check_database, True),
    "redis": (check_redis, True),
    "worker": (check_worker, True),
    "scheduler": (check_scheduler, True),
    "google": (lambda: check_provider("google"), False),
    "github": (lambda: check_provider("github"), False),
}


def _enabled(name):
    provider = settings.OAUTH_PROVIDERS.get(name)
    return provider is None or bool(provider["client_id"])


def run_checks():
    """Return (status, dependencies), where status is "ok", "degraded" or "error"."""
    # No "with" block: leaving it would wait for the threads that are still blocked
    executor = ThreadPoolExecutor(max_workers=len(CHECKS))
    futures = {name: executor.submit(check) for name, (check, _) in CHECKS.items() if _enabled(name)}
    wait(futures.values(), timeout=DEADLINE)
    executor.shutdown(wait=False, cancel_futures=True)

    dependencies = {}
    for name, (_, required) in CHECKS.items():
        future = futures.get(name)
        if future is None:
            result = "disabled"
        elif not future.done() or future.cancelled():
            result = "timeout"
        elif future.exception():
            result = "error"
            logger.warning("Health check %s failed: %s", name, type(future.exception()).__name__)
        else:
            result = "ok"
        dependencies[name] = {"status": result, "required": required}

    # The heartbeat needs the worker: without it, nothing can be said about beat
    if dependencies["worker"]["status"] != "ok" and dependencies["scheduler"]["status"] != "ok":
        dependencies["scheduler"]["status"] = "unknown"

    failing = [d for d in dependencies.values() if d["status"] not in ("ok", "disabled")]
    if any(d["required"] for d in failing):
        return "error", dependencies
    return ("degraded" if failing else "ok"), dependencies
