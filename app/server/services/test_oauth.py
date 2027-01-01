"""Subscription to a service through OAuth2: attempt bound to the user, tokens stored encrypted."""

from datetime import timedelta
from unittest import mock
from urllib.parse import parse_qs, urlparse

import requests
from django.contrib.auth import get_user_model
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import OAuthState
from accounts.oauth import OAuthError
from accounts.test_oauth import fake_response

from .models import ServiceSubscription
from .oauth import SERVICES, get_access_token

User = get_user_model()

REDIRECT = "http://localhost:4000/services/callback/google"
PROVIDERS = {
    "google": {"client_id": "google-id", "client_secret": "google-secret"},
    "github": {"client_id": "github-id", "client_secret": "github-secret"},
}
GOOGLE_SCOPE = SERVICES["google"]["scope"]


@override_settings(OAUTH_PROVIDERS=PROVIDERS, OAUTH_ALLOWED_REDIRECT_URIS=[REDIRECT])
class SubscriptionFlowTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(email="a@x.com", username="a", password="x")
        self.client.force_authenticate(self.user)

    def start(self, service="google", redirect_uri=REDIRECT):
        return self.client.get(f"/api/subscriptions/{service}/authorize", {"redirect_uri": redirect_uri})

    def callback(self, state, service="google", tokens=None):
        tokens = tokens or {
            "access_token": "secret-access",
            "refresh_token": "secret-refresh",
            "expires_in": 3600,
            "scope": GOOGLE_SCOPE,
        }
        with mock.patch("accounts.oauth.requests.post") as post:
            post.return_value = fake_response(tokens)
            response = self.client.post(
                f"/api/subscriptions/{service}/callback", {"code": "the-code", "state": state}, format="json"
            )
        return response, post

    def test_authorize_needs_a_logged_in_user(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.start().status_code, 401)

    def test_authorize_url_asks_for_offline_access_with_pkce(self):
        response = self.start()
        self.assertEqual(response.status_code, 200)
        query = parse_qs(urlparse(response.data["authorization_url"]).query)
        self.assertEqual(query["state"], [response.data["state"]])
        self.assertEqual(query["code_challenge_method"], ["S256"])
        self.assertEqual(query["scope"], [GOOGLE_SCOPE])
        self.assertEqual(query["access_type"], ["offline"])
        self.assertEqual(OAuthState.objects.get(state=response.data["state"]).user, self.user)

    def test_unknown_service_and_bad_redirect_are_refused(self):
        self.assertEqual(self.start(service="myspace").status_code, 400)
        self.assertEqual(self.start(redirect_uri="https://evil.example").status_code, 400)
        with override_settings(OAUTH_PROVIDERS={}):
            self.assertEqual(self.start().status_code, 400)

    def test_mobile_app_gets_the_code_through_the_web_client(self):
        mobile, relay = "mobile://services/callback/google", "https://area.test/mobile/services/callback/google"
        with override_settings(OAUTH_ALLOWED_REDIRECT_URIS=[mobile], WEB_URL="https://area.test"):
            response = self.start(redirect_uri=mobile)
            query = parse_qs(urlparse(response.data["authorization_url"]).query)
            self.assertEqual(query["redirect_uri"], [relay])
            # The provider compares both addresses: the exchange must send the same one
            response, post = self.callback(response.data["state"])
            self.assertEqual(response.status_code, 201)
            self.assertEqual(post.call_args.kwargs["data"]["redirect_uri"], relay)
            self.assertEqual(self.start(redirect_uri="mobile://evil").status_code, 400)

    def test_callback_stores_the_tokens_and_never_returns_them(self):
        response, post = self.callback(self.start().data["state"])
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["service"], "google")
        self.assertNotIn("secret-", response.content.decode())
        # The PKCE verifier goes with the code
        self.assertIn("code_verifier", post.call_args.kwargs["data"])
        subscription = ServiceSubscription.objects.get(user=self.user, service="google")
        self.assertEqual(subscription.access_token, "secret-access")
        self.assertEqual(subscription.refresh_token, "secret-refresh")
        self.assertGreater(subscription.expires_at, timezone.now())

    def test_subscribing_again_updates_and_keeps_the_refresh_token(self):
        self.callback(self.start().data["state"])
        response, _ = self.callback(
            self.start().data["state"], tokens={"access_token": "secret-new", "scope": GOOGLE_SCOPE}
        )
        self.assertEqual(response.status_code, 201)
        subscription = ServiceSubscription.objects.get()
        self.assertEqual(subscription.access_token, "secret-new")
        self.assertEqual(subscription.refresh_token, "secret-refresh")
        self.assertIsNone(subscription.expires_at)

    def test_github_token_without_expiry(self):
        with override_settings(OAUTH_ALLOWED_REDIRECT_URIS=[REDIRECT]):
            state = self.start(service="github").data["state"]
        response, _ = self.callback(
            state, service="github", tokens={"access_token": "secret-gh", "scope": "repo"}
        )
        self.assertEqual(response.status_code, 201)
        subscription = ServiceSubscription.objects.get(service="github")
        self.assertEqual(subscription.refresh_token, "")
        self.assertIsNone(subscription.expires_at)

    def test_missing_permission_is_refused(self):
        tokens = {"access_token": "secret-access", "scope": SERVICES["google"]["scope"].split()[0]}
        response, _ = self.callback(self.start().data["state"], tokens=tokens)
        self.assertEqual(response.status_code, 400)
        self.assertFalse(ServiceSubscription.objects.exists())

    def test_state_of_another_user_is_refused(self):
        state = self.start().data["state"]
        other = User.objects.create_user(email="b@x.com", username="b", password="x")
        self.client.force_authenticate(other)
        self.assertEqual(self.callback(state)[0].status_code, 400)
        self.assertFalse(ServiceSubscription.objects.exists())

    def test_login_and_subscription_states_cannot_be_swapped(self):
        login_state = self.client.get(
            "/api/auth/oauth/google/authorize", {"redirect_uri": REDIRECT}
        ).data["state"]
        self.assertEqual(self.callback(login_state)[0].status_code, 400)

        subscription_state = self.start().data["state"]
        self.client.force_authenticate(None)
        response = self.client.post(
            "/api/auth/oauth/google/callback", {"code": "c", "state": subscription_state}, format="json"
        )
        self.assertEqual(response.status_code, 400)

    def test_state_works_only_once(self):
        state = self.start().data["state"]
        self.assertEqual(self.callback(state)[0].status_code, 201)
        self.assertEqual(self.callback(state)[0].status_code, 400)

    def test_provider_refusal_or_outage_is_a_clean_error(self):
        state = self.start().data["state"]
        with mock.patch("accounts.oauth.requests.post") as post:
            post.return_value = fake_response({"error": "invalid_grant"}, ok=False)
            response = self.client.post(
                "/api/subscriptions/google/callback", {"code": "c", "state": state}, format="json"
            )
        self.assertEqual(response.status_code, 400)

        state = self.start().data["state"]
        with mock.patch("accounts.oauth.requests.post", side_effect=requests.ConnectionError("down")):
            response = self.client.post(
                "/api/subscriptions/google/callback", {"code": "c", "state": state}, format="json"
            )
        self.assertEqual(response.status_code, 400)
        self.assertFalse(ServiceSubscription.objects.exists())


@override_settings(OAUTH_PROVIDERS=PROVIDERS)
class AccessTokenTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(email="a@x.com", username="a", password="x")
        self.subscription = ServiceSubscription.objects.create(
            user=self.user,
            service="google",
            access_token="secret-old",
            refresh_token="secret-refresh",
            expires_at=timezone.now() + timedelta(seconds=30),
        )

    def refresh(self, tokens, ok=True):
        with mock.patch("services.oauth.requests.post") as post:
            post.return_value = fake_response(tokens, ok=ok)
            token = get_access_token(self.subscription)
        return token, post

    def test_valid_token_is_used_without_calling_the_provider(self):
        for expires_at in (timezone.now() + timedelta(hours=1), None):
            self.subscription.expires_at = expires_at
            with mock.patch("services.oauth.requests.post") as post:
                self.assertEqual(get_access_token(self.subscription), "secret-old")
            post.assert_not_called()

    def test_token_expiring_soon_is_refreshed(self):
        token, post = self.refresh({"access_token": "secret-new", "expires_in": 3600})
        self.assertEqual(token, "secret-new")
        self.assertEqual(post.call_args.kwargs["data"]["grant_type"], "refresh_token")
        self.subscription.refresh_from_db()
        self.assertEqual(self.subscription.access_token, "secret-new")
        # Not sent back by the provider: the stored one is kept
        self.assertEqual(self.subscription.refresh_token, "secret-refresh")
        self.assertGreater(self.subscription.expires_at, timezone.now() + timedelta(minutes=30))

    def test_rotated_refresh_token_is_stored(self):
        self.refresh({"access_token": "secret-new", "refresh_token": "secret-rotated", "expires_in": 60})
        self.subscription.refresh_from_db()
        self.assertEqual(self.subscription.refresh_token, "secret-rotated")

    def test_refused_refresh_keeps_the_old_tokens(self):
        with self.assertRaises(OAuthError):
            self.refresh({"error": "invalid_grant"}, ok=False)
        self.subscription.refresh_from_db()
        self.assertEqual(self.subscription.refresh_token, "secret-refresh")

    def test_expired_without_refresh_token_needs_a_new_subscription(self):
        self.subscription.refresh_token = ""
        self.subscription.save()
        with self.assertRaises(OAuthError):
            self.refresh({"access_token": "never-used"})


@override_settings(OAUTH_PROVIDERS=PROVIDERS)
class SubscriptionListAndDeleteTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(email="a@x.com", username="a", password="x")
        self.other = User.objects.create_user(email="b@x.com", username="b", password="x")
        self.client.force_authenticate(self.user)
        for user in (self.user, self.other):
            for service in ("google", "github"):
                ServiceSubscription.objects.create(
                    user=user, service=service, access_token="secret-access", refresh_token="secret-refresh"
                )

    def test_list_shows_only_my_subscriptions_without_tokens(self):
        response = self.client.get("/api/subscriptions")
        self.assertEqual(response.status_code, 200)
        self.assertEqual([s["service"] for s in response.data], ["github", "google"])
        self.assertNotIn("secret-", response.content.decode())

    def test_delete_revokes_at_google_then_deletes(self):
        with mock.patch("services.oauth.requests.post") as post:
            post.return_value = fake_response({})
            response = self.client.delete("/api/subscriptions/google")
        self.assertEqual(response.status_code, 204)
        self.assertEqual(post.call_args.kwargs["data"], {"token": "secret-refresh"})
        self.assertFalse(self.user.subscriptions.filter(service="google").exists())
        self.assertTrue(self.other.subscriptions.filter(service="google").exists())

    def test_delete_revokes_this_github_token_only(self):
        with mock.patch("services.oauth.requests.delete") as delete:
            delete.return_value = fake_response({})
            self.assertEqual(self.client.delete("/api/subscriptions/github").status_code, 204)
        self.assertIn("/applications/github-id/token", delete.call_args.args[0])
        self.assertEqual(delete.call_args.kwargs["json"], {"access_token": "secret-access"})

    def test_delete_still_deletes_when_the_provider_is_down(self):
        down = mock.patch("services.oauth.requests.post", side_effect=requests.ConnectionError("down"))
        with down, self.assertLogs("services.oauth", "WARNING") as logs:
            self.assertEqual(self.client.delete("/api/subscriptions/google").status_code, 204)
        self.assertNotIn("secret-", "".join(logs.output))
        self.assertFalse(self.user.subscriptions.filter(service="google").exists())

    def test_delete_without_subscription_is_not_found(self):
        self.user.subscriptions.all().delete()
        self.assertEqual(self.client.delete("/api/subscriptions/google").status_code, 404)
