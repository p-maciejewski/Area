from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

User = get_user_model()

PASSWORD = "S3cure-pass!"


class AuthApiTests(APITestCase):
    def register(self, email="alice@x.com", username="alice", password=PASSWORD):
        return self.client.post(
            "/api/auth/register",
            {"email": email, "username": username, "password": password},
            format="json",
        )

    def register_and_log_in(self):
        self.register()
        User.objects.update(email_verified=True)
        return self.client.post(
            "/api/auth/login", {"email": "alice@x.com", "password": PASSWORD}, format="json"
        ).data["token"]

    def test_register_returns_the_user_without_token(self):
        response = self.register()
        self.assertEqual(response.status_code, 201)
        self.assertNotIn("token", response.data)
        self.assertEqual(response.data["email"], "alice@x.com")
        self.assertNotIn("password", response.data)

    def test_register_rejects_duplicate_email_any_case(self):
        self.register()
        response = self.register(email="ALICE@x.com", username="alice2")
        self.assertEqual(response.status_code, 400)
        self.assertIn("email", response.data)

    def test_register_rejects_weak_password(self):
        response = self.register(password="123")
        self.assertEqual(response.status_code, 400)

    def test_login_with_good_and_bad_password(self):
        self.register_and_log_in()
        ok = self.client.post("/api/auth/login", {"email": "Alice@x.com", "password": PASSWORD}, format="json")
        self.assertEqual(ok.status_code, 200)
        self.assertIn("token", ok.data)
        bad = self.client.post("/api/auth/login", {"email": "alice@x.com", "password": "wrong"}, format="json")
        self.assertEqual(bad.status_code, 401)

    def test_inactive_user_cannot_log_in(self):
        self.register()
        User.objects.filter(email="alice@x.com").update(is_active=False)
        response = self.client.post("/api/auth/login", {"email": "alice@x.com", "password": PASSWORD}, format="json")
        self.assertEqual(response.status_code, 401)

    def test_me_requires_token(self):
        self.assertEqual(self.client.get("/api/auth/me").status_code, 401)
        token = self.register_and_log_in()
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        response = self.client.get("/api/auth/me")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["username"], "alice")

    def test_logout_revokes_token(self):
        token = self.register_and_log_in()
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        self.assertEqual(self.client.post("/api/auth/logout").status_code, 204)
        self.assertEqual(self.client.get("/api/auth/me").status_code, 401)

    def test_delete_needs_the_password(self):
        token = self.register_and_log_in()
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        wrong = self.client.post("/api/auth/delete", {"password": "wrong"}, format="json")
        self.assertEqual(wrong.status_code, 403)
        self.assertTrue(User.objects.filter(email="alice@x.com").exists())

    def test_delete(self):
        token = self.register_and_log_in()
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        response = self.client.post("/api/auth/delete", {"password": PASSWORD}, format="json")
        self.assertEqual(response.status_code, 204)
        self.assertFalse(User.objects.filter(email="alice@x.com").exists())
        # The old token no longer works
        self.assertEqual(self.client.get("/api/auth/me").status_code, 401)

    def test_account_without_password_confirms_with_email(self):
        user = User.objects.create(email="oidc@x.com", username="oidc")
        user.set_unusable_password()
        user.save()
        self.client.force_authenticate(user)
        wrong = self.client.post("/api/auth/delete", {"email": "other@x.com"}, format="json")
        self.assertEqual(wrong.status_code, 403)
        # A password is useless for this account
        guess = self.client.post("/api/auth/delete", {"password": "anything"}, format="json")
        self.assertEqual(guess.status_code, 403)
        ok = self.client.post("/api/auth/delete", {"email": "OIDC@x.com"}, format="json")
        self.assertEqual(ok.status_code, 204)
        self.assertFalse(User.objects.filter(pk=user.pk).exists())

    def test_account_with_password_cannot_confirm_with_email(self):
        token = self.register_and_log_in()
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        response = self.client.post("/api/auth/delete", {"email": "alice@x.com"}, format="json")
        self.assertEqual(response.status_code, 403)
        self.assertTrue(User.objects.filter(email="alice@x.com").exists())