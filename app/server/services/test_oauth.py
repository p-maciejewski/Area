"""Subscription to a service through OAuth2: attempt bound to the user, tokens stored encrypted."""

from unittest import mock
from urllib.parse import parse_qs, urlparse

import requests
from django.contrib.auth import get_user_model
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import OAuthState
from accounts.test_oauth import fake_response

from .models import ServiceSubscription
from .oauth import SERVICES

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
