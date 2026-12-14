"""The clients discover services and nodes from the server: about.json and /api/node-types."""

import time
from unittest import mock

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from .registry import NODE_TYPES, NodeType

User = get_user_model()


class FakeReaction(NodeType):
    service, action, kind = "github", "comment_issue", "reaction"
    description = "Comments an issue."
    parameters = {"body": "Text of the comment"}
    publishes = {"url": "Address of the comment"}
    needs_subscription = True


class CatalogueTests(APITestCase):
    def setUp(self):
        patcher = mock.patch.dict(NODE_TYPES, {("github", "comment_issue"): FakeReaction()})
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_about_json_follows_the_subject_format(self):
        response = self.client.get("/about.json", REMOTE_ADDR="10.0.0.7")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["client"], {"host": "10.0.0.7"})
        self.assertAlmostEqual(response.data["server"]["current_time"], time.time(), delta=5)
        services = {service["name"]: service for service in response.data["server"]["services"]}
        self.assertEqual(
            services["timer"]["actions"],
            [{"name": "every", "description": NODE_TYPES[("timer", "every")].description}],
        )
        self.assertIn("comment_issue", [reaction["name"] for reaction in services["github"]["reactions"]])
        # The condition is part of the engine, not an Action or a REAction
        self.assertNotIn("condition", services)

    def test_node_types_need_a_login(self):
        self.assertEqual(self.client.get("/api/node-types").status_code, 401)

    def test_node_types_describe_parameters_and_published_keys(self):
        self.client.force_authenticate(User.objects.create_user(email="a@x.com", username="a", password="x"))
        response = self.client.get("/api/node-types")
        self.assertEqual(response.status_code, 200)
        by_id = {(node["service"], node["action"]): node for node in response.data}
        self.assertEqual(set(by_id), set(NODE_TYPES))
        comment = by_id[("github", "comment_issue")]
        self.assertEqual(comment["parameters"], {"body": "Text of the comment"})
        self.assertEqual(comment["publishes"], {"url": "Address of the comment"})
        self.assertTrue(comment["needs_subscription"])
        self.assertFalse(by_id[("timer", "every")]["needs_subscription"])
