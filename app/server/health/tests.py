"""Health endpoint: each failure is named, bounded in time and leaks nothing."""

import time
from unittest import mock

from django.test import SimpleTestCase

from . import checks


def broken():
    raise ConnectionError("postgres://area_user:secret@db:5432")


class HealthTests(SimpleTestCase):
    def get(self, **replaced):
        fakes = {name: (replaced.get(name, lambda: None), required) for name, (_, required) in checks.CHECKS.items()}
        providers = {"google": {"client_id": "id"}, "github": {"client_id": "id"}}
        with mock.patch.object(checks, "CHECKS", fakes), self.settings(OAUTH_PROVIDERS=providers):
            return self.client.get("/api/health")

    def test_everything_works(self):
        response = self.get()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "ok")

    def test_a_required_failure_is_named_and_leaks_nothing(self):
        with self.assertLogs("health.checks", level="WARNING") as logs:
            response = self.get(database=broken)
        self.assertEqual(response.status_code, 503)
        dependencies = response.json()["dependencies"]
        self.assertEqual([n for n, d in dependencies.items() if d["status"] != "ok"], ["database"])
        self.assertNotIn("secret", response.content.decode() + "".join(logs.output))

    def test_a_provider_failure_only_degrades(self):
        with self.assertLogs("health.checks", level="WARNING"):
            response = self.get(google=broken)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "degraded")

    def test_a_blocked_check_does_not_block_the_answer(self):
        start = time.monotonic()
        response = self.get(database=lambda: time.sleep(2))
        self.assertLess(time.monotonic() - start, 1)
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json()["dependencies"]["database"]["status"], "timeout")
