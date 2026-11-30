from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from .models import Workflow

User = get_user_model()


class WorkflowAPITests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username="testuser",
            password="TestPassword123!",
        )
        self.client.force_authenticate(user=self.user)

    def test_create_and_list_workflow(self):
        response = self.client.post(
            "/api/workflows",
            {"name": "My workflow"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

        response = self.client.get("/api/workflows")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 1)

    def test_toggle_workflow(self):
        workflow = Workflow.objects.create(
            owner=self.user,
            name="My workflow",
        )
        response = self.client.patch(
            f"/api/workflows/{workflow.id}/enabled",
            {"enabled": False},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        workflow.refresh_from_db()
        self.assertFalse(workflow.enabled)

    def test_register_and_login(self):
        response = self.client.post(
            "/api/auth/register",
            {
                "username": "newuser",
                "email": "new@example.com",
                "password": "AnotherPassword123!",
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertIn("token", response.data)

        self.client.force_authenticate(user=None)
        response = self.client.post(
            "/api/auth/login",
            {
                "username": "newuser",
                "password": "AnotherPassword123!",
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("token", response.data)

    def test_workflows_require_authentication(self):
        self.client.force_authenticate(user=None)
        response = self.client.get("/api/workflows")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


class HookDeduplicationTests(APITestCase):
    """A3: the same event delivered twice creates a single execution."""

    def setUp(self):
        user = User.objects.create_user(username="hookuser", password="TestPassword123!")
        self.workflow = Workflow.objects.create(owner=user, name="Hooked workflow")

    def test_duplicate_event_is_processed_once(self):
        from .models import Execution, ProcessedEvent
        from .tasks import process_hook_event

        args = (str(self.workflow.id), "evt-42", {"subject": "hello"})
        # apply() runs the task in this process, without a broker
        first = process_hook_event.apply(args=args).get()
        second = process_hook_event.apply(args=args).get()

        self.assertEqual(first, "processed")
        self.assertEqual(second, "duplicate")
        self.assertEqual(ProcessedEvent.objects.filter(workflow=self.workflow).count(), 1)
        self.assertEqual(Execution.objects.filter(workflow=self.workflow).count(), 1)


class OidcLoginTests(APITestCase):
    """A2: OIDC login with Google through django-allauth, with PKCE."""

    def test_login_redirects_to_provider_with_pkce(self):
        from urllib.parse import parse_qs, urlparse

        response = self.client.post("/accounts/google/login/")
        self.assertEqual(response.status_code, 302)

        location = urlparse(response["Location"])
        query = parse_qs(location.query)
        self.assertEqual(location.netloc, "accounts.google.com")
        self.assertIn("openid", query["scope"][0])
        self.assertIn("state", query)
        self.assertEqual(query["code_challenge_method"], ["S256"])
        self.assertIn("code_challenge", query)
        self.assertTrue(query["redirect_uri"][0].endswith("/accounts/google/login/callback/"))

    def test_unsolicited_callback_is_rejected(self):
        # A callback with a state the server never issued must not log anyone in
        response = self.client.get(
            "/accounts/google/login/callback/",
            {"state": "forged-state", "code": "stolen-code"},
        )
        self.assertNotIn("_auth_user_id", self.client.session)
        self.assertNotEqual(response.status_code, 500)


class BearerTokenAndErrorFormatTests(APITestCase):
    """The real token header and the error format used by every client."""

    def test_bearer_token_gives_access(self):
        response = self.client.post(
            "/api/auth/register",
            {"username": "bearer", "password": "LongEnough123!"},
            format="json",
        )
        token = response.data["token"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        self.assertEqual(self.client.get("/api/workflows").status_code, status.HTTP_200_OK)

    def test_errors_have_a_detail_field(self):
        response = self.client.post("/api/auth/register", {"username": "x", "password": "short"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(list(response.data), ["detail"])
        self.assertIn("password", response.data["detail"])
