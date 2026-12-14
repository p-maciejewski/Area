"""Workflow API: a user creates, reads, edits and deletes their own workflows."""

from unittest import mock

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from .models import Edge, Node, Workflow
from .registry import NODE_TYPES, NodeType

User = get_user_model()


class Shout(NodeType):
    """Fake reaction: publishes its text in upper case."""

    service, action, kind = "test", "shout", "reaction"
    description = "Returns the text in upper case."
    parameters = {"text": "Text to shout"}
    publishes = {"text": "Text in upper case"}

    def run(self, parameters, user):
        return {"text": parameters["text"].upper()}


FAKE_NODES = {("test", "shout"): Shout()}


def sample_workflow(**overrides):
    """Timer, then a condition, then one reaction on each branch."""
    data = {
        "name": "Noon shout",
        "nodes": [
            {"name": "trigger", "service": "timer", "action": "every", "parameters": {"minutes": "5"}},
            {
                "name": "check", "service": "condition", "action": "compare",
                "parameters": {"value": "{{ trigger.time }}", "operator": "contains", "expected": "12:"},
            },
            {"name": "noon", "service": "test", "action": "shout", "parameters": {"text": "noon {{ trigger.date }}"}},
            {"name": "other", "service": "test", "action": "shout", "parameters": {"text": "not noon"}},
        ],
        "edges": [
            {"source": "trigger", "target": "check"},
            {"source": "check", "target": "noon", "branch": "true"},
            {"source": "check", "target": "other", "branch": "false"},
        ],
    }
    data.update(overrides)
    return data


class WorkflowAPITestCase(APITestCase):
    def setUp(self):
        patcher = mock.patch.dict(NODE_TYPES, FAKE_NODES)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.user = User.objects.create_user(email="a@x.com", username="a", password="x")
        self.client.force_authenticate(self.user)

    def create(self, data=None):
        return self.client.post("/api/workflows", data or sample_workflow(), format="json")


class WorkflowAPITests(WorkflowAPITestCase):
    def test_needs_a_login(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get("/api/workflows").status_code, 401)

    def test_create_and_read_back(self):
        response = self.create()
        self.assertEqual(response.status_code, 201, response.data)
        self.assertFalse(response.data["enabled"])
        kinds = {node["name"]: node["kind"] for node in response.data["nodes"]}
        self.assertEqual(kinds, {"trigger": "trigger", "check": "condition", "noon": "reaction", "other": "reaction"})
        read = self.client.get(f"/api/workflows/{response.data['id']}").data
        self.assertEqual(
            sorted((e["source"], e["target"], e["branch"]) for e in read["edges"]),
            [("check", "noon", "true"), ("check", "other", "false"), ("trigger", "check", "")],
        )
        self.assertEqual(Workflow.objects.get().owner, self.user)

    def test_only_my_workflows(self):
        workflow_id = self.create().data["id"]
        other = User.objects.create_user(email="b@x.com", username="b", password="x")
        self.client.force_authenticate(other)
        self.assertEqual(self.client.get("/api/workflows").data, [])
        self.assertEqual(self.client.get(f"/api/workflows/{workflow_id}").status_code, 404)
        self.assertEqual(self.client.delete(f"/api/workflows/{workflow_id}").status_code, 404)
        self.assertTrue(Workflow.objects.exists())

    def test_put_replaces_the_nodes_and_links(self):
        workflow_id = self.create().data["id"]
        data = sample_workflow(
            name="Shorter",
            nodes=sample_workflow()["nodes"][:1] + [
                {"name": "say", "service": "test", "action": "shout", "parameters": {"text": "hi"}}
            ],
            edges=[{"source": "trigger", "target": "say"}],
        )
        response = self.client.put(f"/api/workflows/{workflow_id}", data, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(sorted(Node.objects.values_list("name", flat=True)), ["say", "trigger"])
        self.assertEqual(Edge.objects.count(), 1)

    def test_patch_enables_without_touching_the_nodes(self):
        workflow_id = self.create().data["id"]
        response = self.client.patch(f"/api/workflows/{workflow_id}", {"enabled": True}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertTrue(Workflow.objects.get().enabled)
        self.assertEqual(Node.objects.count(), 4)
        response = self.client.patch(f"/api/workflows/{workflow_id}", {"nodes": []}, format="json")
        self.assertEqual(response.status_code, 400)

    def test_delete(self):
        workflow_id = self.create().data["id"]
        self.assertEqual(self.client.delete(f"/api/workflows/{workflow_id}").status_code, 204)
        self.assertFalse(Node.objects.exists())

    def test_invalid_nodes_are_refused(self):
        def with_node(**changes):
            nodes = sample_workflow()["nodes"]
            nodes[2] = {**nodes[2], **changes}
            return sample_workflow(nodes=nodes)

        cases = {
            "unknown type": with_node(action="whisper"),
            "name with a dot": with_node(name="no.on"),
            "name with a digit first": with_node(name="2nd"),
            "parameter not a text": with_node(parameters={"text": 12}),
            "duplicate name": with_node(name="other"),
            "link to an unknown node": sample_workflow(edges=[{"source": "trigger", "target": "ghost"}]),
        }
        for case, data in cases.items():
            with self.subTest(case):
                self.assertEqual(self.create(data).status_code, 400)
        self.assertFalse(Workflow.objects.exists())
