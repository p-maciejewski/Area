"""Hooks: Celery beat checks the triggers of the enabled workflows and the worker runs the events."""

from datetime import timedelta
from unittest import mock

from django.test import override_settings
from django.utils import timezone

from config.celery import app as celery_app
from services.models import ServiceSubscription
from services.test_github import REQUEST, answer, issue, triage_workflow

from .models import Execution, HookState, Workflow
from .registry import NODE_TYPES, NodeType
from .tasks import check_hooks, check_workflow, run_event
from .test_api import WorkflowAPITestCase, sample_workflow


class Broken(NodeType):
    service, action, kind = "test", "broken", "trigger"
    description = "A trigger whose service cannot be reached."

    def poll(self, parameters, state, user):
        raise ConnectionError("The service cannot be reached.")


@override_settings(HOOK_INTERVAL_SECONDS=60)
class HookTests(WorkflowAPITestCase):
    def setUp(self):
        super().setUp()
        patcher = mock.patch.dict(NODE_TYPES, {("test", "broken"): Broken()})
        patcher.start()
        self.addCleanup(patcher.stop)
        # Queued tasks run at once, in the test process
        celery_app.conf.task_always_eager = True
        self.addCleanup(setattr, celery_app.conf, "task_always_eager", False)

    def workflow(self, **overrides):
        response = self.create(sample_workflow(**{"enabled": True, **overrides}))
        self.assertEqual(response.status_code, 201, response.data)
        return Workflow.objects.get(pk=response.data["id"])

    def later(self, workflow):
        """Move the last check of the workflow back in time, as if the next tick had come."""
        HookState.objects.filter(workflow=workflow).update(checked_at=timezone.now() - timedelta(minutes=10))

    def test_the_schedule_checks_the_hooks_every_interval(self):
        from django.conf import settings

        entry = settings.CELERY_BEAT_SCHEDULE["check-hooks"]
        self.assertEqual(entry["task"], check_hooks.name)
        self.assertEqual(entry["schedule"], settings.HOOK_INTERVAL_SECONDS)

    def test_an_enabled_workflow_runs_on_its_own(self):
        workflow = self.workflow()
        self.assertEqual(check_hooks(), 1)
        execution = workflow.executions.get()
        self.assertEqual(execution.status, Execution.Status.SUCCEEDED)
        self.assertEqual(execution.steps.count(), 3)

    def test_a_disabled_workflow_is_not_checked(self):
        workflow = self.workflow(enabled=False)
        self.assertEqual(check_hooks(), 0)
        self.assertEqual(check_workflow(workflow.pk), 0)
        self.assertFalse(workflow.executions.exists())

    def test_a_second_check_right_after_the_first_does_nothing(self):
        workflow = self.workflow(nodes=[
            {"name": "trigger", "service": "timer", "action": "every", "parameters": {"minutes": "1"}},
            {"name": "say", "service": "test", "action": "shout", "parameters": {"text": "hi"}},
        ], edges=[{"source": "trigger", "target": "say"}])
        self.assertEqual(check_workflow(workflow.pk), 1)
        # Same tick delivered twice, or two workers: the second one finds the workflow just checked
        self.assertEqual(check_workflow(workflow.pk), 0)
        self.assertEqual(workflow.executions.count(), 1)

    def test_a_failing_trigger_keeps_its_state_and_does_not_raise(self):
        workflow = self.workflow(nodes=[
            {"name": "trigger", "service": "test", "action": "broken", "parameters": {}},
            {"name": "say", "service": "test", "action": "shout", "parameters": {"text": "hi"}},
        ], edges=[{"source": "trigger", "target": "say"}])
        HookState.objects.create(workflow=workflow, data={"last": 3})
        with self.assertLogs("workflows.tasks", level="WARNING"):
            self.assertEqual(check_workflow(workflow.pk), 0)
        self.assertEqual(HookState.objects.get(workflow=workflow).data, {"last": 3})

    def test_an_event_delivered_twice_runs_once(self):
        workflow = self.workflow()
        data = {"date": "2026-12-14", "time": "12:00"}
        self.assertEqual(run_event(workflow.pk, "evt-1", data), Execution.Status.SUCCEEDED)
        self.assertIsNone(run_event(workflow.pk, "evt-1", data))
        self.assertEqual(workflow.executions.count(), 1)

    def test_an_event_of_a_workflow_disabled_since_does_not_run(self):
        workflow = self.workflow()
        Workflow.objects.filter(pk=workflow.pk).update(enabled=False)
        self.assertIsNone(run_event(workflow.pk, "evt-1", {"date": "d", "time": "t"}))
        self.assertFalse(workflow.executions.exists())

    def test_a_new_trigger_or_enabling_again_starts_the_hook_over(self):
        workflow = self.workflow()
        HookState.objects.create(workflow=workflow, data={"last": 3})
        self.client.put(f"/api/workflows/{workflow.pk}", sample_workflow(enabled=True), format="json")
        self.assertFalse(HookState.objects.filter(workflow=workflow).exists())

        HookState.objects.create(workflow=workflow, data={"last": 3})
        self.client.patch(f"/api/workflows/{workflow.pk}", {"name": "Renamed"}, format="json")
        self.assertTrue(HookState.objects.filter(workflow=workflow).exists())
        self.client.patch(f"/api/workflows/{workflow.pk}", {"enabled": False}, format="json")
        self.client.patch(f"/api/workflows/{workflow.pk}", {"enabled": True}, format="json")
        self.assertFalse(HookState.objects.filter(workflow=workflow).exists())

    def test_a_new_github_issue_runs_the_triage_workflow(self):
        ServiceSubscription.objects.create(user=self.user, service="github", access_token="token")
        response = self.create(triage_workflow() | {"enabled": True})
        self.assertEqual(response.status_code, 201, response.data)
        workflow = Workflow.objects.get(pk=response.data["id"])

        # First check: the issues already there are only remembered
        with mock.patch(REQUEST, return_value=answer([issue(4)])):
            self.assertEqual(check_hooks(), 1)
        self.assertFalse(workflow.executions.exists())

        # Next tick: issue 5 was opened in between
        self.later(workflow)
        github = [answer([issue(5, "Bug: crash"), issue(4)]), answer([{"name": "bug"}]), answer({"html_url": "c"})]
        with mock.patch(REQUEST, side_effect=github):
            self.assertEqual(check_hooks(), 1)
        execution = workflow.executions.get()
        self.assertEqual(execution.status, Execution.Status.SUCCEEDED)
        self.assertEqual([step.node_name for step in execution.steps.all()], ["trigger", "is_bug", "label", "answer_bug"])
