from datetime import timedelta
from unittest import mock

from django.core.exceptions import ImproperlyConfigured
from django.test import SimpleTestCase
from django.utils import timezone

from .registry import NODE_TYPES, NodeType, get_node_type, register


class RegistryTests(SimpleTestCase):
    def test_built_in_nodes_are_registered_at_startup(self):
        self.assertEqual(get_node_type("timer", "every").kind, "trigger")
        self.assertEqual(get_node_type("condition", "compare").kind, "condition")
        self.assertIsNone(get_node_type("timer", "unknown"))

    def test_every_node_type_declares_what_it_needs_and_publishes(self):
        for node_type in NODE_TYPES.values():
            self.assertTrue(node_type.description, node_type)
            for text in (*node_type.parameters.values(), *node_type.publishes.values()):
                self.assertTrue(text, node_type)

    def test_a_node_type_is_registered_once(self):
        class Twice(NodeType):
            service, action, kind = "timer", "every", "trigger"

        with self.assertRaises(ImproperlyConfigured):
            register(Twice)

    def test_unknown_kind_is_refused(self):
        class Strange(NodeType):
            service, action, kind = "test", "strange", "loop"

        with self.assertRaises(ImproperlyConfigured):
            register(Strange)
        self.assertIsNone(get_node_type("test", "strange"))


class TimerTests(SimpleTestCase):
    timer = get_node_type("timer", "every")

    def test_first_check_starts_the_workflow(self):
        events, state = self.timer.poll({"minutes": "5"}, {}, user=None)
        self.assertEqual(len(events), 1)
        self.assertEqual(set(events[0]["data"]), set(self.timer.publishes))
        self.assertEqual(state["last"], events[0]["id"])

    def test_waits_for_the_interval(self):
        _, state = self.timer.poll({"minutes": "5"}, {}, user=None)
        self.assertEqual(self.timer.poll({"minutes": "5"}, state, user=None), ([], state))
        later = timezone.now() + timedelta(minutes=6)
        with mock.patch("workflows.nodes.timezone.now", return_value=later):
            events, _ = self.timer.poll({"minutes": "5"}, state, user=None)
        self.assertEqual(len(events), 1)

    def test_minutes_must_be_a_positive_whole_number(self):
        self.assertEqual(self.timer.check({"minutes": "10"}), [])
        for bad in ("0", "-1", "1.5", "ten", ""):
            self.assertTrue(self.timer.check({"minutes": bad}), bad)


class CompareTests(SimpleTestCase):
    compare = get_node_type("condition", "compare")

    def result(self, value, operator, expected):
        return self.compare.run({"value": value, "operator": operator, "expected": expected}, user=None)["result"]

    def test_text_operators_ignore_case(self):
        self.assertTrue(self.result("Bug", "equals", "bug"))
        self.assertFalse(self.result("Bug", "not_equals", "BUG"))
        self.assertTrue(self.result("Crash on login", "contains", "LOGIN"))
        self.assertTrue(self.result("Feature", "not_contains", "bug"))

    def test_number_operators(self):
        self.assertTrue(self.result("10", "greater_than", "9.5"))
        self.assertFalse(self.result("10", "less_than", "2"))
        with self.assertRaises(ValueError):
            self.result("ten", "greater_than", "2")

    def test_unknown_operator_is_refused_at_save(self):
        self.assertEqual(self.compare.check({"operator": "contains"}), [])
        self.assertTrue(self.compare.check({"operator": "matches"}))
