from django.contrib.auth import get_user_model
from django.db import IntegrityError
from django.test import TestCase

User = get_user_model()


class UserModelTests(TestCase):
    def test_create_user_hashes_password(self):
        user = User.objects.create_user(email="a@x.com", username="a", password="S3cure-pass!")
        self.assertNotEqual(user.password, "S3cure-pass!")
        self.assertTrue(user.check_password("S3cure-pass!"))

    def test_email_is_unique_case_insensitive(self):
        User.objects.create_user(email="bob@x.com", username="bob1", password="x")
        with self.assertRaises(IntegrityError):
            User.objects.create_user(email="BOB@x.com", username="bob2", password="x")

    def test_login_with_email(self):
        User.objects.create_user(email="c@x.com", username="c", password="S3cure-pass!")
        self.assertTrue(self.client.login(email="c@x.com", password="S3cure-pass!"))

    def test_admin_user_pages(self):
        admin = User.objects.create_superuser(email="root@x.com", username="root", password="x")
        self.client.force_login(admin)
        self.assertEqual(self.client.get("/admin/accounts/user/").status_code, 200)
        self.assertEqual(self.client.get("/admin/accounts/user/add/").status_code, 200)