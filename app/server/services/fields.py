"""Model field encrypted by the application before it reaches the database."""

import base64
import hashlib

from cryptography.fernet import Fernet, MultiFernet
from django.conf import settings
from django.db import models


def _key(secret):
    # Own key per purpose: a leak of another key derived from SECRET_KEY does not expose the tokens
    digest = hashlib.sha256(f"area.encrypted-field:{secret}".encode()).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def _fernet():
    # Encrypts with SECRET_KEY, still decrypts with SECRET_KEY_FALLBACKS after a key rotation
    return MultiFernet([_key(secret) for secret in (settings.SECRET_KEY, *settings.SECRET_KEY_FALLBACKS)])


class EncryptedTextField(models.TextField):
    """Text encrypted with Fernet (AES + HMAC). A modified value fails to decrypt instead of being read."""

    def from_db_value(self, value, expression, connection):
        if not value:
            return value
        return _fernet().decrypt(value.encode()).decode()

    def get_prep_value(self, value):
        value = super().get_prep_value(value)
        if not value:
            return value
        return _fernet().encrypt(value.encode()).decode()
