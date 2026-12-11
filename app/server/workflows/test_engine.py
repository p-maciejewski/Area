"""Execution engine: order, condition branch, data-only substitution, missing values, failures."""

from unittest import mock

from .engine import execute, substitute
from .models import Execution, Workflow
from .registry import NODE_TYPES, NodeType
from .test_api import WorkflowAPITestCase, sample_workflow
from .test_validation import TRIGGER, chain, shout


class Fail(NodeType):
    service, action, kind = "test", "fail", "reaction"
    description = "Always fails."
    parameters = {"text": "Ignored"}

    def run(self, parameters, user):
        raise RuntimeError("The service answered 500.")


def fail(name):
    return {"name": name, "service": "test", "action": "fail", "parameters": {"text": "x"}}


class EngineTests(WorkflowAPITestCase):
    def setUp(self):
        super().setUp()
        patcher = mock.patch.dict(NODE_TYPES, {("test", "fail"): Fail()})
        patcher.start()
        self.addCleanup(patcher.stop)

    def run_workflow(self, data, event):
        response = self.create(data)
        self.assertEqual(response.status_code, 201, response.data)
        return execute(Workflow.objects.get(pk=response.data["id"]), event)

    def steps(self, execution):
        return [(step.node_name, step.status) for step in execution.steps.all()]

    def test_condition_follows_the_true_branch(self):
        execution = self.run_workflow(sample_workflow(), {"date": "2026-12-11", "time": "12:30"})
        self.assertEqual(execution.status, Execution.Status.SUCCEEDED)
        self.assertEqual(self.steps(execution), [("trigger", "succeeded"), ("check", "succeeded"), ("noon", "succeeded")])
        noon = execution.steps.get(node_name="noon")
        self.assertEqual(noon.inputs, {"parameters": {"text": "noon 2026-12-11"}})
        self.assertEqual(noon.outputs, {"text": "NOON 2026-12-11"})
        self.assertIsNotNone(execution.finished_at)

    def test_condition_follows_the_false_branch(self):
        execution = self.run_workflow(sample_workflow(), {"date": "2026-12-11", "time": "08:00"})
        self.assertEqual([name for name, _ in self.steps(execution)], ["trigger", "check", "other"])
        self.assertEqual(execution.steps.get(node_name="check").outputs, {"result": False})

    def test_values_flow_along_a_long_chain(self):
        nodes = [TRIGGER, shout("r0", "{{ trigger.date }}")]
        nodes += [shout(f"r{index}", f"{{{{ r{index - 1}.text }}}}!") for index in range(1, 6)]
        execution = self.run_workflow(chain(*nodes), {"date": "d", "time": "t"})
        self.assertEqual(execution.steps.last().outputs, {"text": "D!!!!!"})
        self.assertEqual([step.position for step in execution.steps.all()], list(range(7)))

    def test_code_in_a_parameter_stays_plain_text(self):
        execution = self.run_workflow(
            chain(TRIGGER, shout("a", "{{ __import__('os') }} {{ trigger.date }}")), {"date": "d", "time": "t"}
        )
        self.assertEqual(execution.steps.last().inputs["parameters"]["text"], "{{ __import__('os') }} d")

    def test_published_values_are_never_read_again(self):
        execution = self.run_workflow(
            chain(TRIGGER, shout("a", "{{ trigger.date }}")), {"date": "{{ trigger.time }}", "time": "secret"}
        )
        self.assertEqual(execution.steps.last().inputs["parameters"]["text"], "{{ trigger.time }}")

    def test_missing_values_become_empty_text_and_are_listed(self):
        execution = self.run_workflow(
            chain(TRIGGER, shout("a", "[{{ trigger.date }}|{{ trigger.time }}]")), {"date": None}
        )
        step = execution.steps.last()
        self.assertEqual(step.status, "succeeded")
        self.assertEqual(step.inputs["parameters"]["text"], "[|]")
        self.assertEqual(step.inputs["missing"], ["{{ trigger.date }}", "{{ trigger.time }}"])

    def test_a_failure_stops_the_execution(self):
        execution = self.run_workflow(
            chain(TRIGGER, shout("first"), fail("broken"), shout("never")), {"date": "d", "time": "t"}
        )
        self.assertEqual(execution.status, Execution.Status.FAILED)
        self.assertEqual(self.steps(execution), [("trigger", "succeeded"), ("first", "succeeded"), ("broken", "failed")])
        self.assertEqual(execution.steps.last().error, "The service answered 500.")

    def test_a_node_type_removed_after_the_save_fails_cleanly(self):
        response = self.create(chain(TRIGGER, fail("gone")))
        with mock.patch.dict(NODE_TYPES):
            del NODE_TYPES[("test", "fail")]
            execution = execute(Workflow.objects.get(pk=response.data["id"]), {})
        self.assertEqual(execution.status, Execution.Status.FAILED)
        self.assertIn("no longer exists", execution.steps.last().error)


class SubstituteTests(WorkflowAPITestCase):
    def test_values_that_are_not_text_use_the_json_spelling(self):
        published = {"n": {"count": 3, "ok": True, "tags": ["a", "b"]}}
        values, missing = substitute({"text": "{{ n.count }} {{ n.ok }} {{ n.tags }}"}, published)
        self.assertEqual(values, {"text": '3 true ["a", "b"]'})
        self.assertEqual(missing, [])
