"""Validation at save time: every invalid workflow is refused with a clear message."""

from itertools import pairwise

from .models import Workflow
from .test_api import WorkflowAPITestCase, sample_workflow


def shout(name, text="hi"):
    return {"name": name, "service": "test", "action": "shout", "parameters": {"text": text}}


def link(source, target, branch=""):
    return {"source": source, "target": target, "branch": branch}


TRIGGER = sample_workflow()["nodes"][0]
CHECK = sample_workflow()["nodes"][1]
BRANCHES = [link("trigger", "check"), link("check", "noon", "true"), link("check", "other", "false")]


def chain(*nodes, edges=None):
    """A workflow whose nodes follow each other in order, unless edges are given."""
    names = [node["name"] for node in nodes]
    return sample_workflow(
        nodes=list(nodes), edges=edges if edges is not None else [link(a, b) for a, b in pairwise(names)]
    )


class ValidationTests(WorkflowAPITestCase):
    def assert_refused(self, data, message):
        response = self.create(data)
        self.assertEqual(response.status_code, 400)
        errors = " ".join(response.data["non_field_errors"])
        self.assertIn(message, errors)
        self.assertFalse(Workflow.objects.exists())

    def test_valid_workflows_are_saved(self):
        self.assertEqual(self.create().status_code, 201)
        # Long chain: each reaction reads the one before it
        nodes = [TRIGGER, shout("r0", "{{ trigger.date }}")]
        nodes += [shout(f"r{index}", f"{{{{ r{index - 1}.text }}}}") for index in range(1, 10)]
        self.assertEqual(self.create(chain(*nodes)).status_code, 201)

    def test_a_condition_branch_can_be_empty(self):
        only_true = sample_workflow(
            nodes=sample_workflow()["nodes"][:3], edges=[link("trigger", "check"), link("check", "noon", "true")]
        )
        self.assertEqual(self.create(only_true).status_code, 201)

    def test_structure(self):
        cases = {
            "exactly one trigger, this one has 0": chain(shout("a"), shout("b")),
            "exactly one trigger, this one has 2": chain(TRIGGER, {**TRIGGER, "name": "again"}, shout("a")),
            "at least one reaction": chain(TRIGGER),
            "at most one condition": sample_workflow(
                nodes=[TRIGGER, CHECK, {**CHECK, "name": "check2"}, shout("noon"), shout("other"), shout("x"), shout("y")],
                edges=[*BRANCHES, link("noon", "check2"), link("check2", "x", "true"), link("check2", "y", "false")],
            ),
            "must be first": chain(shout("a"), TRIGGER, edges=[link("a", "trigger")]),
            "x follows noon and other: branches never merge": sample_workflow(
                nodes=[*sample_workflow()["nodes"], shout("x")],
                edges=[*BRANCHES, link("noon", "x"), link("other", "x")],
            ),
            "only a condition splits it": chain(
                TRIGGER, shout("a"), shout("b"), edges=[link("trigger", "a"), link("trigger", "b")]
            ),
            "cannot link to itself": chain(TRIGGER, shout("a"), edges=[link("trigger", "a"), link("a", "a")]),
            "not the one leaving trigger": chain(TRIGGER, shout("a"), edges=[link("trigger", "a", "true")]),
            "must be on the true or false branch": sample_workflow(
                edges=[link("trigger", "check"), link("check", "noon"), link("noon", "other")]
            ),
            "needs a node on its true branch, its false branch, or both": chain(TRIGGER, shout("a"), CHECK),
            "Not linked to the trigger: a, b": chain(
                TRIGGER, shout("c"), shout("a"), shout("b"),
                edges=[link("trigger", "c"), link("a", "b"), link("b", "a")],
            ),
        }
        for message, data in cases.items():
            with self.subTest(message):
                self.assert_refused(data, message)

    def test_parameters(self):
        cases = {
            "missing parameter 'text'": chain(TRIGGER, {**shout("a"), "parameters": {}}),
            "unknown parameter 'color'": chain(TRIGGER, {**shout("a"), "parameters": {"text": "hi", "color": "red"}}),
            "trigger: minutes must be a whole number": chain({**TRIGGER, "parameters": {"minutes": "0"}}, shout("a")),
            # A value that only exists at run time cannot be checked now: here it can never be valid
            "trigger: minutes": chain({**TRIGGER, "parameters": {"minutes": "{{ trigger.time }}"}}, shout("a")),
        }
        for message, data in cases.items():
            with self.subTest(message):
                self.assert_refused(data, message)

    def test_references(self):
        def other_says(text):
            nodes = sample_workflow()["nodes"]
            nodes[3] = shout("other", text)
            return sample_workflow(nodes=nodes)

        cases = {
            "names a node that does not run before other": other_says("{{ ghost.text }}"),
            # noon runs on the other branch: its values never exist when other runs
            "{{ noon.text }} names a node that does not run before other": other_says("{{ noon.text }}"),
            "trigger does not publish 'title'. It publishes: date, time": other_says("{{ trigger.title }}"),
        }
        for message, data in cases.items():
            with self.subTest(message):
                self.assert_refused(data, message)

    def test_a_node_cannot_read_itself_or_a_later_node(self):
        self.assert_refused(
            chain(TRIGGER, shout("a", "{{ b.text }}"), shout("b", "{{ b.text }}")),
            "{{ b.text }} names a node that does not run before a",
        )

    def test_text_that_is_not_a_reference_is_accepted_as_text(self):
        data = chain(TRIGGER, shout("a", "{{ __import__('os') }} {{ trigger }} {trigger.date}"))
        self.assertEqual(self.create(data).status_code, 201)

    def test_enabling_does_not_skip_the_checks(self):
        workflow_id = self.create().data["id"]
        response = self.client.patch(
            f"/api/workflows/{workflow_id}",
            {"enabled": True, **chain(TRIGGER, CHECK, shout("a"))},
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertFalse(Workflow.objects.get().enabled)
