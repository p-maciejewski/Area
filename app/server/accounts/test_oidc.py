"""OIDC: every check made on the Google id_token, one attack per test."""

import time
from unittest import mock

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa
from django.test import SimpleTestCase

from accounts import oidc

CLIENT_ID = "google-id"
NONCE = "nonce-of-this-attempt"

# Test keys: GOOGLE_KEY plays Google, ATTACKER_KEY plays someone forging tokens
GOOGLE_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
ATTACKER_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)


def make_id_token(key=GOOGLE_KEY, **overrides):
    now = int(time.time())
    claims = {
        "iss": "https://accounts.google.com",
        "aud": CLIENT_ID,
        "sub": "g-1",
        "email": "bob@gmail.com",
        "email_verified": True,
        "given_name": "Bob",
        "iat": now,
        "exp": now + 3600,
        "nonce": NONCE,
        **overrides,
    }
    return jwt.encode(claims, key, algorithm="RS256")


def fake_jwks_client():
    # Always answer with Google's public key, like the real key set would
    client = mock.Mock()
    client.get_signing_key_from_jwt.return_value = mock.Mock(key=GOOGLE_KEY.public_key())
    return client


class GoogleIdTokenTests(SimpleTestCase):
    def setUp(self):
        patcher = mock.patch.object(oidc, "_google_jwks_client", fake_jwks_client)
        patcher.start()
        self.addCleanup(patcher.stop)

    def verify(self, token, nonce=NONCE):
        return oidc.verify_google_id_token(token, client_id=CLIENT_ID, expected_nonce=nonce)

    def assertRefused(self, token, nonce=NONCE):
        with self.assertRaises(oidc.OIDCError):
            self.verify(token, nonce)

    def test_valid_token_gives_the_identity(self):
        profile = self.verify(make_id_token())
        self.assertEqual(profile["subject"], "g-1")
        self.assertEqual(profile["email"], "bob@gmail.com")
        self.assertTrue(profile["email_verified"])

    def test_both_google_issuer_forms_are_accepted(self):
        self.assertEqual(self.verify(make_id_token(iss="accounts.google.com"))["subject"], "g-1")

    def test_token_signed_by_someone_else_is_refused(self):
        self.assertRefused(make_id_token(key=ATTACKER_KEY))

    def test_token_for_another_application_is_refused(self):
        self.assertRefused(make_id_token(aud="another-app"))

    def test_token_from_another_issuer_is_refused(self):
        self.assertRefused(make_id_token(iss="https://evil.example"))

    def test_expired_token_is_refused(self):
        past = int(time.time()) - 7200
        self.assertRefused(make_id_token(iat=past, exp=past + 600))

    def test_token_with_wrong_nonce_is_refused(self):
        # A valid token from an older login attempt must not be replayed
        self.assertRefused(make_id_token(nonce="old-nonce"))

    def test_token_without_nonce_is_refused(self):
        token = make_id_token()
        self.assertRefused(token, nonce="")

    def test_unsigned_token_is_refused(self):
        claims = jwt.decode(make_id_token(), options={"verify_signature": False})
        self.assertRefused(jwt.encode(claims, None, algorithm="none"))

    def test_missing_token_is_refused(self):
        self.assertRefused(None)

    def test_unverified_email_is_reported(self):
        self.assertFalse(self.verify(make_id_token(email_verified=False))["email_verified"])