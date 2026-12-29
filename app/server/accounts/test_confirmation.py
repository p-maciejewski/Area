import re
from unittest.mock import patch
from urllib.parse import unquote

from django.contrib.auth import get_user_model
from django.core import mail
from rest_framework.test import APITestCase

User = get_user_model()

ACCOUNT = {"email": "alice@x.com", "username": "alice", "password": "S3cure-pass!"}


class ConfirmationTests(APITestCase):
    def post(self, path, data):
        return self.client.post(f"/api/auth/{path}", data, format="json")

    def login(self):
        return self.post("login", {"email": ACCOUNT["email"], "password": ACCOUNT["password"]})

    def sent_token(self):
        return unquote(re.search(r"token=(\S+)", mail.outbox[-1].body).group(1))

    def test_login_works_only_after_the_link(self):
        self.assertEqual(self.post("register", ACCOUNT).status_code, 201)
        self.assertEqual(mail.outbox[0].to, ["alice@x.com"])
        self.assertEqual(self.login().status_code, 403)
        self.assertEqual(self.post("confirm", {"token": self.sent_token()}).status_code, 204)
        self.assertEqual(self.login().status_code, 200)

    def test_wrong_password_is_not_told_about_the_confirmation(self):
        self.post("register", ACCOUNT)
        response = self.post("login", {"email": "alice@x.com", "password": "wrong"})
        self.assertEqual(response.status_code, 401)

    def test_modified_or_expired_link_is_refused(self):
        self.post("register", ACCOUNT)
        token = self.sent_token()
        self.assertEqual(self.post("confirm", {"token": "x" + token}).status_code, 400)
        with patch("accounts.confirmation.CONFIRMATION_MAX_AGE", -1):
            self.assertEqual(self.post("confirm", {"token": token}).status_code, 400)
        self.assertFalse(User.objects.get().email_verified)

    def test_link_does_not_confirm_another_address(self):
        self.post("register", ACCOUNT)
        User.objects.update(email="other@x.com")
        self.assertEqual(self.post("confirm", {"token": self.sent_token()}).status_code, 400)

    def test_resend_only_mails_unconfirmed_accounts_with_the_same_answer(self):
        self.post("register", ACCOUNT)
        self.assertEqual(self.post("confirm/resend", {"email": "Alice@x.com"}).status_code, 204)
        self.assertEqual(len(mail.outbox), 2)
        User.objects.update(email_verified=True)
        self.assertEqual(self.post("confirm/resend", {"email": "alice@x.com"}).status_code, 204)
        self.assertEqual(self.post("confirm/resend", {"email": "nobody@x.com"}).status_code, 204)
        self.assertEqual(len(mail.outbox), 2)

    def test_mail_server_down_keeps_the_account(self):
        with (
            patch("accounts.confirmation.send_mail", side_effect=ConnectionRefusedError),
            self.assertLogs("accounts.confirmation", "ERROR"),
        ):
            self.assertEqual(self.post("register", ACCOUNT).status_code, 201)
        self.assertTrue(User.objects.exists())
