"""Login flow shared by every provider: state, PKCE, redirect, account linking."""

from datetime import timedelta
from unittest import mock
from urllib.parse import parse_qs, urlparse

from django.contrib.auth import get_user_model
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from accounts import oidc
from accounts.models import ExternalIdentity, OAuthState
from accounts.test_oidc import CLIENT_ID, fake_jwks_client, make_id_token

User = get_user_model()

REDIRECT = "http://localhost:4000/auth/callback/google"
PROVIDERS = {
    "google": {"client_id": CLIENT_ID, "client_secret": "google-secret"},
    "github": {"client_id": "github-id", "client_secret": "github-secret"},
}


def fake_response(payload, ok=True):
    response = mock.Mock(ok=ok)
    response.json.return_value = payload
    response.raise_for_status.return_value = None
    return response


@override_settings(OAUTH_PROVIDERS=PROVIDERS, OAUTH_ALLOWED_REDIRECT_URIS=[REDIRECT])
class OAuthFlowTests(APITestCase):
    def setUp(self):
        patcher = mock.patch.object(oidc, "_google_jwks_client", fake_jwks_client)
        patcher.start()
        self.addCleanup(patcher.stop)

    def start(self, provider="google", redirect_uri=REDIRECT):
        return self.client.get(
            f"/api/auth/oauth/{provider}/authorize", {"redirect_uri": redirect_uri}
        )

    def callback(self, state, provider="google", code="the-code"):
        return self.client.post(
            f"/api/auth/oauth/{provider}/callback", {"code": code, "state": state}, format="json"
        )

    def nonce_of(self, state):
        return OAuthState.objects.get(state=state).nonce

    def google_login(self, state, **claims):
        token = make_id_token(**{"nonce": self.nonce_of(state), **claims})
        with mock.patch("accounts.oauth.requests.post") as post:
            post.return_value = fake_response({"access_token": "at", "id_token": token})
            response = self.callback(state)
        return response, post

    def test_authorize_url_contains_state_pkce_and_nonce(self):
        response = self.start()
        self.assertEqual(response.status_code, 200)
        query = parse_qs(urlparse(response.data["authorization_url"]).query)
        self.assertEqual(query["state"], [response.data["state"]])
        self.assertEqual(query["code_challenge_method"], ["S256"])
        self.assertEqual(query["client_id"], [CLIENT_ID])
        self.assertIn("openid", query["scope"][0])
        self.assertEqual(query["nonce"], [self.nonce_of(response.data["state"])])

    def test_unknown_provider_and_bad_redirect_are_refused(self):
        self.assertEqual(self.start(provider="myspace").status_code, 400)
        self.assertEqual(self.start(redirect_uri="https://evil.example").status_code, 400)

    def test_google_login_creates_user_and_identity(self):
        state = self.start().data["state"]
        response, post = self.google_login(state, email="Bob@Gmail.com")
        self.assertEqual(response.status_code, 200)
        self.assertIn("token", response.data)
        user = User.objects.get(email="bob@gmail.com")
        self.assertFalse(user.has_usable_password())
        self.assertTrue(ExternalIdentity.objects.filter(user=user, provider="google", subject="g-1").exists())
        # The PKCE verifier is sent with the code
        self.assertIn("code_verifier", post.call_args.kwargs["data"])

    def test_invalid_id_token_does_not_log_in(self):
        state = self.start().data["state"]
        response, _ = self.google_login(state, aud="another-app")
        self.assertEqual(response.status_code, 400)
        self.assertFalse(User.objects.exists())

    def test_state_works_only_once(self):
        state = self.start().data["state"]
        nonce = self.nonce_of(state)
        self.assertEqual(self.google_login(state)[0].status_code, 200)
        token = make_id_token(nonce=nonce)
        with mock.patch("accounts.oauth.requests.post") as post:
            post.return_value = fake_response({"access_token": "at", "id_token": token})
            self.assertEqual(self.callback(state).status_code, 400)

    def test_forged_or_expired_state_is_refused(self):
        self.assertEqual(self.callback("forged").status_code, 400)
        state = self.start().data["state"]
        OAuthState.objects.filter(state=state).update(created_at=timezone.now() - timedelta(hours=1))
        self.assertEqual(self.google_login(state)[0].status_code, 400)

    def test_second_login_reuses_the_same_account(self):
        first = self.google_login(self.start().data["state"])[0]
        second = self.google_login(self.start().data["state"])[0]
        self.assertEqual(first.data["user"]["id"], second.data["user"]["id"])
        self.assertEqual(User.objects.count(), 1)

    def test_verified_email_links_existing_account(self):
        existing = User.objects.create_user(email="bob@gmail.com", username="bob", password="x")
        response, _ = self.google_login(self.start().data["state"])
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["user"]["id"], existing.id)

    def test_link_drops_the_password_of_an_unconfirmed_account(self):
        # Someone registered with the address of Bob before he came
        User.objects.create_user(email="bob@gmail.com", username="bob", password="x")
        self.google_login(self.start().data["state"])
        user = User.objects.get()
        self.assertTrue(user.email_verified)
        self.assertFalse(user.has_usable_password())

    def test_link_keeps_the_password_of_a_confirmed_account(self):
        User.objects.create_user(email="bob@gmail.com", username="bob", password="x", email_verified=True)
        self.google_login(self.start().data["state"])
        self.assertTrue(User.objects.get().has_usable_password())

    def test_unverified_email_is_refused(self):
        User.objects.create_user(email="bob@gmail.com", username="bob", password="x")
        response, _ = self.google_login(self.start().data["state"], email_verified=False)
        self.assertEqual(response.status_code, 400)
        self.assertFalse(ExternalIdentity.objects.exists())

    def test_disabled_account_is_refused(self):
        User.objects.create_user(email="bob@gmail.com", username="bob", password="x", is_active=False)
        response, _ = self.google_login(self.start().data["state"])
        self.assertEqual(response.status_code, 400)

    def test_github_login_uses_primary_verified_email(self):
        state = self.start(provider="github").data["state"]
        # GitHub is not an OIDC provider: no nonce
        self.assertEqual(self.nonce_of(state), "")
        with mock.patch("accounts.oauth.requests.post") as post, mock.patch(
            "accounts.oauth.requests.get"
        ) as get:
            post.return_value = fake_response({"access_token": "at"})
            get.side_effect = [
                fake_response({"id": 42, "login": "octocat"}),
                fake_response([
                    {"email": "other@x.com", "primary": False, "verified": True},
                    {"email": "octo@x.com", "primary": True, "verified": True},
                ]),
            ]
            response = self.callback(state, provider="github")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["user"]["email"], "octo@x.com")
        self.assertEqual(response.data["user"]["username"], "octocat")

    def test_provider_refusal_is_a_clean_error(self):
        state = self.start().data["state"]
        with mock.patch("accounts.oauth.requests.post") as post:
            post.return_value = fake_response({"error": "invalid_grant"}, ok=False)
            self.assertEqual(self.callback(state).status_code, 400)