"""Settings of the account: preferences, username, password and email address."""

import re
from unittest.mock import patch
from urllib.parse import unquote

from django.contrib.auth import get_user_model
from django.core import mail
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase

User = get_user_model()

PASSWORD = "S3cure-pass!"
NEW_PASSWORD = "An0ther-pass!"


class SettingsTestCase(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user("alice", "alice@x.com", PASSWORD, email_verified=True)
        self.use(Token.objects.create(user=self.user).key)

    def use(self, token):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

    def patch_me(self, **data):
        return self.client.patch("/api/auth/me", data, format="json")

    def post(self, path, **data):
        return self.client.post(f"/api/auth/{path}", data, format="json")

    def login(self, email, password):
        self.client.credentials()
        return self.post("login", email=email, password=password)

    def without_password(self):
        self.user.set_unusable_password()
        self.user.save()


class PreferencesTests(SettingsTestCase):
    def test_defaults(self):
        data = self.client.get("/api/auth/me").data
        self.assertEqual((data["theme"], data["text_size"], data["language"]), ("system", "medium", "en"))
        self.assertTrue(data["has_password"])

    def test_change_only_the_fields_sent(self):
        self.assertEqual(self.patch_me(theme="dark").status_code, 200)
        self.patch_me(text_size="large", language="fr")
        data = self.client.get("/api/auth/me").data
        self.assertEqual((data["theme"], data["text_size"], data["language"]), ("dark", "large", "fr"))
        self.assertEqual(data["username"], "alice")

    def test_unknown_values_are_refused(self):
        for field in ("theme", "text_size", "language"):
            with self.subTest(field):
                response = self.patch_me(**{field: "nope"})
                self.assertEqual(response.status_code, 400)
                self.assertIn(field, response.data)

    def test_settings_need_a_login(self):
        self.client.credentials()
        self.assertEqual(self.patch_me(theme="dark").status_code, 401)
        self.assertEqual(self.post("password").status_code, 401)
        self.assertEqual(self.post("email").status_code, 401)

    def test_username(self):
        User.objects.create_user("bob", "bob@x.com", PASSWORD)
        self.assertEqual(self.patch_me(username="BOB").status_code, 400)
        self.assertEqual(self.patch_me(username="  ").status_code, 400)
        self.assertEqual(self.patch_me(username="Alice").data["username"], "Alice")
        self.assertEqual(self.patch_me(username="carol").data["username"], "carol")

    def test_protected_fields_are_not_changed_here(self):
        self.patch_me(email="evil@x.com", password="x", is_staff=True, email_verified=False, theme="dark")
        self.user.refresh_from_db()
        self.assertEqual(self.user.email, "alice@x.com")
        self.assertFalse(self.user.is_staff)
        self.assertTrue(self.user.email_verified)
        self.assertTrue(self.user.check_password(PASSWORD))


class PasswordTests(SettingsTestCase):
    def test_change_logs_out_the_other_devices(self):
        response = self.post("password", current_password=PASSWORD, new_password=NEW_PASSWORD)
        self.assertEqual(response.status_code, 200)
        # The old token is dead, the new one works
        self.assertEqual(self.client.get("/api/auth/me").status_code, 401)
        self.use(response.data["token"])
        self.assertEqual(self.client.get("/api/auth/me").status_code, 200)
        self.assertEqual(self.login("alice@x.com", PASSWORD).status_code, 401)
        self.assertEqual(self.login("alice@x.com", NEW_PASSWORD).status_code, 200)

    def test_wrong_or_weak_password_changes_nothing(self):
        wrong = self.post("password", current_password="wrong", new_password=NEW_PASSWORD)
        self.assertEqual(wrong.status_code, 403)
        weak = self.post("password", current_password=PASSWORD, new_password="123")
        self.assertEqual(weak.status_code, 400)
        self.assertIn("new_password", weak.data)
        self.assertEqual(self.client.get("/api/auth/me").status_code, 200)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(PASSWORD))

    def test_account_without_password_is_refused(self):
        self.without_password()
        self.assertFalse(self.client.get("/api/auth/me").data["has_password"])
        response = self.post("password", current_password="x", new_password=NEW_PASSWORD)
        self.assertEqual(response.status_code, 403)


class EmailTests(SettingsTestCase):
    def ask(self, email="new@x.com", password=PASSWORD):
        return self.post("email", email=email, password=password)

    def sent_token(self):
        message = next(m for m in reversed(mail.outbox) if "token=" in m.body)
        return unquote(re.search(r"token=(\S+)", message.body).group(1))

    def email(self):
        self.user.refresh_from_db()
        return self.user.email

    def test_the_address_changes_only_after_the_link(self):
        self.assertEqual(self.ask("New@x.com").status_code, 204)
        self.assertEqual([m.to for m in mail.outbox], [["new@x.com"], ["alice@x.com"]])
        # The old address is warned, without the link
        self.assertNotIn("token=", mail.outbox[1].body)
        self.assertEqual(self.email(), "alice@x.com")
        self.assertEqual(self.post("confirm", token=self.sent_token()).status_code, 204)
        self.assertEqual(self.email(), "new@x.com")
        self.assertEqual(self.login("new@x.com", PASSWORD).status_code, 200)
        self.assertEqual(self.login("alice@x.com", PASSWORD).status_code, 401)

    def test_the_link_works_once(self):
        self.ask()
        token = self.sent_token()
        self.assertEqual(self.post("confirm", token=token).status_code, 204)
        self.assertEqual(self.post("confirm", token=token).status_code, 400)

    def test_an_expired_link_is_refused(self):
        self.ask()
        with patch("accounts.confirmation.CONFIRMATION_MAX_AGE", -1):
            self.assertEqual(self.post("confirm", token=self.sent_token()).status_code, 400)
        self.assertEqual(self.email(), "alice@x.com")

    def test_a_new_password_cancels_the_link(self):
        self.ask()
        self.post("password", current_password=PASSWORD, new_password=NEW_PASSWORD)
        self.assertEqual(self.post("confirm", token=self.sent_token()).status_code, 400)
        self.assertEqual(self.email(), "alice@x.com")

    def test_wrong_password_or_no_password_sends_nothing(self):
        self.assertEqual(self.ask(password="wrong").status_code, 403)
        self.without_password()
        self.assertEqual(self.ask().status_code, 403)
        self.assertEqual(mail.outbox, [])

    def test_an_address_already_used_is_refused(self):
        self.ask()
        token = self.sent_token()
        User.objects.create_user("bob", "new@x.com", PASSWORD)
        self.assertEqual(self.ask("NEW@x.com").status_code, 400)
        # Taken after the link was sent
        self.assertEqual(self.post("confirm", token=token).status_code, 400)
        self.assertEqual(self.email(), "alice@x.com")

    def test_mail_server_down_is_reported(self):
        with (
            patch("accounts.confirmation.send_mail", side_effect=ConnectionRefusedError),
            self.assertLogs("accounts.confirmation", "ERROR"),
        ):
            self.assertEqual(self.ask().status_code, 503)
