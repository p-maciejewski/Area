from cryptography.fernet import InvalidToken
from django.contrib.auth import get_user_model
from django.db import IntegrityError, connection
from django.test import TestCase, override_settings

from .models import ServiceSubscription

User = get_user_model()


def stored_value(subscription, column):
    """Read a column as it is in the database, without the field decrypting it."""
    table = ServiceSubscription._meta.db_table
    with connection.cursor() as cursor:
        cursor.execute(f"SELECT {column} FROM {table} WHERE id = %s", [subscription.pk])
        return cursor.fetchone()[0]


class ServiceSubscriptionTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(email="a@x.com", username="a", password="x")

    def subscribe(self, **fields):
        return ServiceSubscription.objects.create(
            user=self.user, service="github", access_token="plain-access", **fields
        )

    def test_tokens_are_encrypted_at_rest(self):
        subscription = self.subscribe(refresh_token="plain-refresh")
        self.assertNotIn("plain-access", stored_value(subscription, "access_token"))
        self.assertNotIn("plain-refresh", stored_value(subscription, "refresh_token"))
        subscription.refresh_from_db()
        self.assertEqual(subscription.access_token, "plain-access")
        self.assertEqual(subscription.refresh_token, "plain-refresh")

    def test_empty_refresh_token_stays_empty(self):
        subscription = self.subscribe()
        self.assertEqual(stored_value(subscription, "refresh_token"), "")
        subscription.refresh_from_db()
        self.assertEqual(subscription.refresh_token, "")

    def test_tokens_survive_a_secret_key_rotation(self):
        with override_settings(SECRET_KEY="old-key"):
            subscription = self.subscribe()
        with override_settings(SECRET_KEY="new-key", SECRET_KEY_FALLBACKS=["old-key"]):
            subscription.refresh_from_db()
        self.assertEqual(subscription.access_token, "plain-access")

    def test_tokens_cannot_be_read_with_another_key(self):
        with override_settings(SECRET_KEY="old-key"):
            subscription = self.subscribe()
        with override_settings(SECRET_KEY="new-key"), self.assertRaises(InvalidToken):
            subscription.refresh_from_db()

    def test_one_subscription_per_service(self):
        self.subscribe()
        with self.assertRaises(IntegrityError):
            self.subscribe()

    def test_text_never_contains_the_tokens(self):
        subscription = self.subscribe(refresh_token="plain-refresh")
        for text in (str(subscription), repr(subscription)):
            self.assertNotIn("plain", text)

    def test_admin_never_shows_the_tokens(self):
        subscription = self.subscribe(refresh_token="plain-refresh")
        admin = User.objects.create_superuser(email="root@x.com", username="root", password="x")
        self.client.force_login(admin)
        base = "/admin/services/servicesubscription/"
        for url in (base, f"{base}{subscription.pk}/change/"):
            response = self.client.get(url)
            self.assertEqual(response.status_code, 200)
            self.assertNotContains(response, "plain-")
            self.assertNotContains(response, stored_value(subscription, "access_token"))
        self.assertEqual(self.client.get(f"{base}add/").status_code, 403)
