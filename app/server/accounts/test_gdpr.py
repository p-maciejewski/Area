"""Personal data (SEC-GDPR): export, deletion that leaves nothing behind, retention."""

from datetime import timedelta
from unittest.mock import patch

import requests
from django.apps import apps
from django.contrib.admin.models import LogEntry
from django.contrib.auth import get_user_model
from django.contrib.sessions.models import Session
from django.db import connection
from django.test import override_settings
from django.utils import timezone
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase

from services.models import ServiceSubscription
from workflows.models import (
    Edge,
    Execution,
    ExecutionStep,
    HookState,
    Node,
    ProcessedEvent,
    Workflow,
)

from . import export
from .models import ExternalIdentity, OAuthState
from .tasks import purge_old_data

User = get_user_model()

PASSWORD = "S3cure-pass!"
PROVIDERS = {name: {"client_id": "id", "client_secret": "secret"} for name in ("google", "github")}


def fill(user, mark):
    """Give the user a row in every table. Each personal value contains the mark."""
    Token.objects.create(user=user)
    ExternalIdentity.objects.create(user=user, provider="google", subject=f"{mark}-subject", email=user.email)
    OAuthState.objects.create(
        user=user, provider="github", state=f"{mark}-state", code_verifier="v", redirect_uri="http://localhost:4000"
    )
    for service in ("google", "github"):
        ServiceSubscription.objects.create(
            user=user, service=service, access_token=f"{mark}-access", refresh_token=f"{mark}-refresh", scope="repo"
        )
    workflow = Workflow.objects.create(owner=user, name=f"{mark} workflow")
    trigger = Node.objects.create(
        workflow=workflow, name="trigger", kind="trigger", service="github", action="issue_opened",
        parameters={"repository": f"{mark}/repo"},
    )
    answer = Node.objects.create(
        workflow=workflow, name="answer", kind="reaction", service="github", action="comment_issue"
    )
    Edge.objects.create(source=trigger, target=answer)
    HookState.objects.create(workflow=workflow, data={"last": 1})
    ProcessedEvent.objects.create(workflow=workflow, event_id=f"{mark}-event")
    execution = Execution.objects.create(workflow=workflow, status="succeeded")
    now = timezone.now()
    ExecutionStep.objects.create(
        execution=execution, node=trigger, node_name="trigger", position=0, status="succeeded",
        outputs={"author": f"{mark}-friend"}, started_at=now, finished_at=now,
    )
    return workflow


def tables_containing(text):
    """Every table of the database with a row that contains the text, whatever the column."""
    found = []
    with connection.cursor() as cursor:
        for table in connection.introspection.table_names(cursor):
            cursor.execute(f'SELECT count(*) FROM "{table}" AS t WHERE t::text ILIKE %s', [f"%{text}%"])
            if cursor.fetchone()[0]:
                found.append(table)
    return found


@override_settings(OAUTH_PROVIDERS=PROVIDERS)
class GdprTestCase(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user("alice", "alice@x.com", PASSWORD, email_verified=True)
        self.workflow = fill(self.user, "alice")
        self.other = User.objects.create_user("bob", "bob@x.com", PASSWORD, email_verified=True)
        fill(self.other, "bob")
        self.admin = User.objects.create_superuser("root", "root@x.com", PASSWORD)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.user.auth_token.key}")

    def as_admin(self, action, user, model="accounts/user", pk=None):
        self.client.credentials()
        self.client.force_login(self.admin)
        data = {"action": action, "_selected_action": [pk or user.pk], "post": "yes"}
        response = self.client.post(f"/admin/{model}/", data)
        self.assertEqual(response.status_code, 302)
        self.client.logout()


class ExportTests(GdprTestCase):
    def test_the_file_holds_every_kind_of_data(self):
        self.as_admin("disable_selected", self.user)
        User.objects.update(is_active=True)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.user.auth_token.key}")
        response = self.client.get("/api/auth/export")
        self.assertEqual(response.status_code, 200)
        self.assertIn('filename="area-export.json"', response["Content-Disposition"])
        data = response.json()
        self.assertEqual(data["account"]["email"], "alice@x.com")
        self.assertEqual(data["identities"][0]["subject"], "alice-subject")
        self.assertEqual([s["service"] for s in data["subscriptions"]], ["github", "google"])
        workflow = data["workflows"][0]
        self.assertEqual(workflow["nodes"][0]["parameters"], {"repository": "alice/repo"})
        self.assertEqual(workflow["edges"], [{"source": "trigger", "target": "answer", "branch": ""}])
        self.assertEqual(workflow["processed_events"][0]["event_id"], "alice-event")
        self.assertEqual(workflow["executions"][0]["steps"][0]["outputs"], {"author": "alice-friend"})
        self.assertEqual([a["action"] for a in data["admin_actions"]], ["Disabled"])

    def test_no_secret_and_nothing_about_someone_else(self):
        content = self.client.get("/api/auth/export").content.decode()
        for secret in ("alice-access", "alice-refresh", "alice-state", self.user.password, self.user.auth_token.key):
            self.assertNotIn(secret, content)
        self.assertNotIn("bob", content)
        self.assertNotIn("root", content)

    def test_export_needs_a_login(self):
        self.client.credentials()
        self.assertEqual(self.client.get("/api/auth/export").status_code, 401)

    def test_a_new_column_must_be_exported_or_excluded(self):
        lists = {
            User: export.ACCOUNT, ExternalIdentity: export.IDENTITY, ServiceSubscription: export.SUBSCRIPTION,
            Workflow: export.WORKFLOW, Node: export.NODE, HookState: export.HOOK_STATE,
            ProcessedEvent: export.PROCESSED_EVENT, Execution: export.EXECUTION, ExecutionStep: export.STEP,
        }
        for model, exported in lists.items():
            columns = {f.name for f in model._meta.concrete_fields if not f.is_relation and f.name != "id"}
            self.assertEqual(columns - set(exported) - export.NOT_EXPORTED, set(), model.__name__)


class DeletionTests(GdprTestCase):
    def delete(self):
        with self.assertLogs("accounts.deletion", "WARNING") as logs:
            response = self.client.post("/api/auth/delete", {"password": PASSWORD}, format="json")
        self.assertEqual(response.status_code, 204)
        return logs.output

    def test_nothing_is_left_in_any_table(self):
        # Without this check, the test would also pass if the search found nothing at all
        self.assertIn("accounts_user", tables_containing("alice"))
        self.assertIn("workflows_executionstep", tables_containing("alice"))
        with patch("services.oauth.requests"):
            self.delete()
        self.assertEqual(tables_containing("alice"), [])
        # The other accounts are untouched
        self.assertEqual(User.objects.count(), 2)
        self.assertEqual(self.other.subscriptions.count(), 2)

    def test_the_tokens_are_revoked_at_each_service(self):
        with patch("services.oauth.requests") as http:
            self.delete()
        self.assertEqual(http.delete.call_args.kwargs["json"], {"access_token": "alice-access"})
        self.assertEqual(http.post.call_args.kwargs["data"], {"token": "alice-refresh"})

    def test_a_service_that_does_not_answer_does_not_prevent_the_deletion(self):
        with (
            patch("services.oauth.requests.post", side_effect=requests.Timeout),
            patch("services.oauth.requests.delete", side_effect=requests.ConnectionError),
            self.assertLogs("services.oauth", "WARNING") as logs,
        ):
            self.delete()
        self.assertEqual(len(logs.output), 2)
        self.assertNotIn("alice", "".join(logs.output))
        self.assertEqual(tables_containing("alice"), [])

    def test_an_unexpected_error_does_not_prevent_the_deletion(self):
        with patch("accounts.deletion.revoke", side_effect=KeyError("alice-access")):
            output = self.delete()
        self.assertEqual(len(output), 3)
        self.assertNotIn("alice", "".join(output))
        self.assertFalse(User.objects.filter(pk=self.user.pk).exists())

    def test_unreadable_tokens_do_not_prevent_the_deletion(self):
        with override_settings(SECRET_KEY="another-key-that-replaced-the-first-one-by-mistake"):
            self.delete()
        self.assertFalse(User.objects.filter(pk=self.user.pk).exists())

    def test_the_audit_keeps_the_action_but_not_the_person(self):
        self.as_admin("disable_selected", self.user)
        self.as_admin("enable_selected", self.user)
        self.as_admin("enable_selected", self.user, "workflows/workflow", self.workflow.pk)
        self.as_admin("disable_selected", self.other)
        self.assertIn("django_admin_log", tables_containing("alice"))
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.user.auth_token.key}")
        with patch("services.oauth.requests"):
            self.delete()
        entries = [(e.object_repr, e.get_change_message(), e.user) for e in LogEntry.objects.order_by("pk")]
        self.assertEqual(entries, [
            ("deleted account", "Disabled", self.admin),
            ("deleted account", "Enabled", self.admin),
            ("deleted account", "Enabled", self.admin),
            ("bob@x.com", "Disabled", self.admin),
        ])

    def test_the_admin_deletes_the_same_way(self):
        with patch("services.oauth.requests") as http, self.assertLogs("accounts.deletion", "WARNING"):
            self.as_admin("delete_selected", self.user)
        self.assertTrue(http.post.called and http.delete.called)
        self.assertEqual(tables_containing("alice"), [])
        self.assertEqual(LogEntry.objects.get().object_repr, "deleted account")

    def test_the_admin_page_of_the_user_deletes_the_same_way(self):
        self.client.credentials()
        self.client.force_login(self.admin)
        with patch("services.oauth.requests") as http, self.assertLogs("accounts.deletion", "WARNING"):
            self.client.post(f"/admin/accounts/user/{self.user.pk}/delete/", {"post": "yes"})
        self.assertTrue(http.post.called and http.delete.called)
        self.assertEqual(tables_containing("alice"), [])

    def test_the_log_names_the_account_by_its_id_only(self):
        user_id = self.user.pk
        with patch("services.oauth.requests"):
            output = self.delete()
        self.assertEqual(output, [f"WARNING:accounts.deletion:Account {user_id} deleted"])


class RetentionTests(GdprTestCase):
    def age(self, queryset, field, **delta):
        queryset.update(**{field: timezone.now() - timedelta(**delta)})

    def test_recent_data_is_kept(self):
        self.age(Execution.objects, "started_at", days=29)
        self.age(ProcessedEvent.objects, "created_at", days=29)
        self.assertEqual(set(purge_old_data().values()), {0})

    def test_old_executions_go_with_their_steps(self):
        self.age(self.workflow.executions, "started_at", days=31)
        self.age(self.workflow.processed_events, "created_at", days=31)
        counts = purge_old_data()
        self.assertEqual((counts["executions"], counts["processed_events"]), (1, 1))
        self.assertEqual(ExecutionStep.objects.count(), 1)
        # The workflow itself stays
        self.assertTrue(Workflow.objects.filter(pk=self.workflow.pk).exists())

    @override_settings(EXECUTION_RETENTION_DAYS=1)
    def test_the_period_is_a_setting(self):
        self.age(Execution.objects, "started_at", days=2)
        self.assertEqual(purge_old_data()["executions"], 2)

    def test_only_accounts_never_confirmed_are_deleted(self):
        User.objects.create_user("ghost", "ghost@x.com", PASSWORD)
        User.objects.create_user("newcomer", "new@x.com", PASSWORD)
        self.age(User.objects.exclude(username="newcomer"), "date_joined", days=8)
        self.assertEqual(purge_old_data()["unconfirmed_accounts"], 1)
        # root was never confirmed either, but administrators are kept
        self.assertEqual(
            set(User.objects.values_list("username", flat=True)), {"alice", "bob", "root", "newcomer"}
        )

    def test_technical_rows_and_old_audit(self):
        self.as_admin("disable_selected", self.other)
        self.age(LogEntry.objects, "action_time", days=366)
        self.age(OAuthState.objects, "created_at", minutes=11)
        Session.objects.create(session_key="old", session_data="x", expire_date=timezone.now() - timedelta(days=1))
        counts = purge_old_data()
        self.assertEqual((counts["audit"], counts["login_attempts"], counts["admin_sessions"]), (1, 2, 1))

    def test_every_table_is_known(self):
        """A new model fails here: add it to docs/security/personal-data.md first."""
        ours = {m.__name__ for app in ("accounts", "services", "workflows") for m in apps.get_app_config(app).get_models()}
        self.assertEqual(ours, {
            "User", "ExternalIdentity", "OAuthState", "Service", "ServiceSubscription", "Workflow", "Node",
            "Edge", "HookState", "ProcessedEvent", "Execution", "ExecutionStep",
        })
