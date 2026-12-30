"""Administration area (ENG-ADMIN): one test per acceptance criterion."""

from unittest import mock

from django.contrib.admin.models import LogEntry
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.authtoken.models import Token

from accounts.oauth import OAuthError
from services.models import Service, ServiceSubscription
from services.oauth import build_authorization_url, subscribe

from .models import HookState, Node, Workflow
from .tasks import check_hooks, check_workflow, run_event

User = get_user_model()


class AdminTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(email="admin@x.com", username="admin", password="x")
        self.user = User.objects.create_user(email="user@x.com", username="user", password="x")
        self.workflow = Workflow.objects.create(owner=self.user, name="Triage", enabled=True)
        Node.objects.create(
            workflow=self.workflow, name="trigger", kind="trigger", service="timer", action="every",
            parameters={"minutes": "1"},
        )
        Node.objects.create(
            workflow=self.workflow, name="label", kind="reaction", service="github", action="add_label",
        )
        self.github = Service.objects.get(name="github")
        self.client.force_login(self.admin)

    def switch_github(self, enabled):
        response = self.client.post(
            f"/admin/services/service/{self.github.pk}/change/", {"enabled": "on"} if enabled else {}
        )
        self.assertEqual(response.status_code, 302)

    def switch_user(self, active):
        data = {"username": "user", **({"is_active": "on"} if active else {})}
        response = self.client.post(f"/admin/accounts/user/{self.user.pk}/change/", data)
        self.assertEqual(response.status_code, 302)

    def assert_stopped(self):
        with mock.patch.object(check_workflow, "delay") as delay:
            self.assertEqual(check_hooks(), 0)
        delay.assert_not_called()
        self.assertEqual(check_workflow(self.workflow.pk), 0)
        # An event already queued does not run either
        self.assertIsNone(run_event(self.workflow.pk, "1", {}))
        self.assertFalse(self.workflow.executions.exists())

    def test_a_normal_user_is_refused(self):
        self.client.force_login(self.user)
        self.assertEqual(self.client.get("/admin/").status_code, 302)

    def test_a_disabled_service_stops_its_workflows(self):
        self.switch_github(False)
        self.assert_stopped()

    def test_enabling_a_service_ignores_the_missed_events(self):
        HookState.objects.create(workflow=self.workflow, data={"last": 3})
        self.switch_github(False)
        self.assertTrue(HookState.objects.exists())
        self.switch_github(True)
        self.assertFalse(HookState.objects.exists())
        with mock.patch.object(check_workflow, "delay"):
            self.assertEqual(check_hooks(), 1)

    def test_a_disabled_service_refuses_subscriptions(self):
        self.switch_github(False)
        with self.assertRaisesMessage(OAuthError, "This service is disabled."):
            build_authorization_url(self.user, "github", "")
        with self.assertRaisesMessage(OAuthError, "This service is disabled."):
            subscribe(self.user, "github", "code", "state")

    def test_a_disabled_user_stops_their_workflows(self):
        HookState.objects.create(workflow=self.workflow, data={"last": 3})
        self.switch_user(False)
        self.assert_stopped()
        self.switch_user(True)
        self.assertFalse(HookState.objects.exists())

    def test_no_token_is_shown(self):
        token = Token.objects.create(user=self.user)
        subscription = ServiceSubscription.objects.create(
            user=self.user, service="github", access_token="SECRET-ACCESS", refresh_token="SECRET-REFRESH"
        )
        self.assertEqual(self.client.get("/admin/authtoken/tokenproxy/").status_code, 404)
        for path in (
            f"services/servicesubscription/{subscription.pk}/change/",
            f"accounts/user/{self.user.pk}/change/",
            f"workflows/workflow/{self.workflow.pk}/change/",
        ):
            page = self.client.get(f"/admin/{path}")
            self.assertEqual(page.status_code, 200)
            for secret in (token.key, "SECRET-ACCESS", "SECRET-REFRESH"):
                self.assertNotContains(page, secret)

    def test_only_the_switch_of_a_workflow_can_be_changed(self):
        path = f"/admin/workflows/workflow/{self.workflow.pk}/change/"
        page = self.client.get(path)
        self.assertNotContains(page, "nodes-0-parameters")
        # Hidden fields of the page, always sent by the browser
        nodes = page.context["inline_admin_formsets"][0].formset.management_form
        hidden = {nodes.add_prefix(name): value for name, value in nodes.initial.items()}
        HookState.objects.create(workflow=self.workflow, data={"last": 3})
        response = self.client.post(path, {**hidden, "name": "Changed", "nodes-0-action": "changed"})
        self.assertEqual(response.status_code, 302)
        self.workflow.refresh_from_db()
        self.assertEqual((self.workflow.name, self.workflow.enabled), ("Triage", False))
        self.assertFalse(self.workflow.nodes.filter(action="changed").exists())
        self.assert_stopped()

        self.client.post(path, {**hidden, "enabled": "on"})
        self.workflow.refresh_from_db()
        self.assertTrue(self.workflow.enabled)
        self.assertFalse(HookState.objects.exists())
        messages = [entry.get_change_message() for entry in LogEntry.objects.order_by("pk")]
        self.assertEqual(messages, ["Disabled", "Enabled"])

    def test_an_administrator_cannot_take_over_an_account(self):
        path = f"/admin/accounts/user/{self.user.pk}/password/"
        self.assertEqual(self.client.get(path).status_code, 403)
        self.client.post(
            f"/admin/accounts/user/{self.user.pk}/change/",
            {"username": "user", "email": "admin@x.com", "is_active": "on"},
        )
        self.user.refresh_from_db()
        self.assertEqual(self.user.email, "user@x.com")
        self.assertEqual(self.client.get("/admin/accounts/externalidentity/add/").status_code, 403)

    def test_actions_of_the_lists(self):
        for path, obj, switch in (
            ("accounts/user", self.user, "is_active"),
            ("services/service", self.github, "enabled"),
            ("workflows/workflow", self.workflow, "enabled"),
        ):
            with self.subTest(path):
                url = f"/admin/{path}/"
                self.assertContains(self.client.get(url), "Disable selected")
                HookState.objects.create(workflow=self.workflow, data={"last": 3})
                self.client.post(url, {"action": "disable_selected", "_selected_action": [obj.pk]})
                obj.refresh_from_db()
                self.assertFalse(getattr(obj, switch))
                self.assert_stopped()
                self.client.post(url, {"action": "enable_selected", "_selected_action": [obj.pk]})
                obj.refresh_from_db()
                self.assertTrue(getattr(obj, switch))
                self.assertFalse(HookState.objects.exists())
        messages = [entry.get_change_message() for entry in LogEntry.objects.order_by("pk")]
        self.assertEqual(messages, ["Disabled", "Enabled"] * 3)

    def test_an_administrator_cannot_disable_themselves_with_the_action(self):
        self.client.post(
            "/admin/accounts/user/", {"action": "disable_selected", "_selected_action": [self.admin.pk, self.user.pk]}
        )
        self.admin.refresh_from_db()
        self.user.refresh_from_db()
        self.assertEqual((self.admin.is_active, self.user.is_active), (True, False))

    def test_changes_are_audited(self):
        self.switch_github(False)
        entry = LogEntry.objects.get()
        self.assertEqual((entry.user, entry.object_repr), (self.admin, "github"))
        self.switch_github(True)
        self.switch_user(False)
        messages = [entry.get_change_message() for entry in LogEntry.objects.order_by("pk")]
        self.assertEqual(messages, ["Disabled", "Enabled", "Disabled"])
        page = self.client.get("/admin/admin/logentry/")
        self.assertContains(page, "admin@x.com")
        self.assertEqual(self.client.get("/admin/admin/logentry/add/").status_code, 403)
