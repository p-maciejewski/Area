"""Hooks: checks of the triggers by Celery, first check, deduplication, failures, state reset."""

from unittest import mock

from .models import Execution, HookState, Workflow
from .registry import NODE_TYPES, NodeType
from .tasks import poll_all, poll_workflow
from .test_api import FAKE_NODES, WorkflowAPITestCase
from .test_validation import chain, shout


class FakeTrigger(NodeType):
    """Trigger fed by the test: returns the events of `pending`, after a first empty check."""

    service, action, kind = "test", "watch", "trigger"
    description = "Fake trigger."
    parameters = {"source": "Ignored"}
    publishes = {"title": "Title of the event"}

    def __init__(self):
        self.pending = []
        self.error = None

    def poll(self, parameters, state, user):
        if self.error:
            raise self.error
        if "seen" not in state:
            return [], {"seen": 0}
        return list(self.pending), {"seen": state["seen"] + len(self.pending)}


def watch_workflow():
    trigger = {"name": "trigger", "service": "test", "action": "watch", "parameters": {"source": "x"}}
    data = chain(trigger, shout("first", "{{ trigger.title }}"), shout("second", "{{ first.text }}!"))
    return {**data, "enabled": True}


class HookTests(WorkflowAPITestCase):
    def setUp(self):
        super().setUp()
        self.trigger = FakeTrigger()
        patcher = mock.patch.dict(NODE_TYPES, {**FAKE_NODES, ("test", "watch"): self.trigger})
        patcher.start()
        self.addCleanup(patcher.stop)
        response = self.create(watch_workflow())
        self.assertEqual(response.status_code, 201, response.data)
        self.workflow = Workflow.objects.get(pk=response.data["id"])

    def test_first_check_only_records_the_state(self):
        self.trigger.pending = [{"id": "1", "data": {"title": "old"}}]
        self.assertEqual(poll_workflow(self.workflow.pk), 0)
        self.assertFalse(Execution.objects.exists())
        self.assertEqual(HookState.objects.get(workflow=self.workflow).data, {"seen": 0})

    def test_new_events_run_the_workflow_once_each(self):
        poll_workflow(self.workflow.pk)
        self.trigger.pending = [{"id": "1", "data": {"title": "a"}}, {"id": "2", "data": {"title": "b"}}]
        self.assertEqual(poll_workflow(self.workflow.pk), 2)
        last_steps = [execution.steps.last().outputs for execution in Execution.objects.order_by("pk")]
        self.assertEqual(last_steps, [{"text": "A!"}, {"text": "B!"}])

    def test_an_event_seen_twice_runs_once(self):
        poll_workflow(self.workflow.pk)
        self.trigger.pending = [{"id": "1", "data": {"title": "a"}}]
        poll_workflow(self.workflow.pk)
        self.assertEqual(poll_workflow(self.workflow.pk), 0)
        self.assertEqual(Execution.objects.count(), 1)

    def test_a_failing_trigger_keeps_the_state_and_raises_nothing(self):
        poll_workflow(self.workflow.pk)
        self.trigger.error = RuntimeError("GitHub answered 502")
        with self.assertLogs("workflows.tasks", "WARNING"):
            self.assertEqual(poll_workflow(self.workflow.pk), 0)
        self.assertEqual(HookState.objects.get(workflow=self.workflow).data, {"seen": 0})

    def test_a_disabled_workflow_is_not_checked(self):
        self.workflow.enabled = False
        self.workflow.save()
        with mock.patch("workflows.tasks.poll_workflow.delay") as delay:
            poll_all()
        delay.assert_not_called()
        self.assertIsNone(poll_workflow(self.workflow.pk))

    def test_poll_all_queues_every_enabled_workflow(self):
        with mock.patch("workflows.tasks.poll_workflow.delay") as delay:
            poll_all()
        delay.assert_called_once_with(self.workflow.pk)

    def test_editing_or_enabling_again_resets_the_state(self):
        poll_workflow(self.workflow.pk)
        response = self.client.put(f"/api/workflows/{self.workflow.pk}", watch_workflow(), format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertFalse(HookState.objects.exists())

        poll_workflow(self.workflow.pk)
        self.client.patch(f"/api/workflows/{self.workflow.pk}", {"enabled": False}, format="json")
        self.assertTrue(HookState.objects.exists())
        self.client.patch(f"/api/workflows/{self.workflow.pk}", {"enabled": True}, format="json")
        self.assertFalse(HookState.objects.exists())
