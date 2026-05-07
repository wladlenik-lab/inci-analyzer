"""
Encryption Service for sensitive data protection.
Uses Fernet symmetric encryption for PII fields.

FIX #8: Encryption key is now derived ONLY from ENCRYPTION_KEY setting,
completely independent of JWT_SECRET_KEY.

Previous implementation derived the Fernet key from JWT_SECRET_KEY (password)
+ ENCRYPTION_KEY (salt via SHA-256). This meant:
  - Rotating JWT_SECRET_KEY (standard security practice after a compromise)
    would change the derived Fernet key → ALL encrypted PII in the database
    became permanently unreadable.

New implementation:
  - Password = ENCRYPTION_KEY  (dedicated field, never shared with JWT)
  - Salt     = fixed, domain-specific constant baked into the code
  - JWT rotation has zero effect on encrypted data.
  - Only changing ENCRYPTION_KEY itself invalidates existing ciphertext
    (as expected for a dedicated encryption key).
"""

import base64
import hashlib
import warnings
from typing import Optional

from cryptography.fernet import Fernet
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

from backend.core.config import settings

# Stable, domain-specific KDF salt.
# This constant must NEVER change after data has been encrypted in production;
# changing it is equivalent to changing the encryption key.
_ENCRYPTION_KDF_SALT = b"inci-analyzer-pii-encryption-v1\x00"


class EncryptionService:
    """
    Application-level encryption for PII database fields (e-mails, etc.).

    The Fernet key is derived via PBKDF2-HMAC-SHA256 from settings.ENCRYPTION_KEY
    using a fixed, application-specific salt.  This makes the encryption key
    fully independent of the JWT signing key.
    """

    _instance: Optional["EncryptionService"] = None
    _fernet: Optional[Fernet] = None

    def __new__(cls) -> "EncryptionService":
        if cls._instance is None:
            cls._instance = super().__new__(cls)
            cls._instance._initialize()
        return cls._instance

    def _initialize(self) -> None:
        """Derive the Fernet key from ENCRYPTION_KEY only (FIX #8)."""
        raw_key = settings.ENCRYPTION_KEY

        if not raw_key or len(raw_key) < 32:
            warnings.warn(
                "ENCRYPTION_KEY is not set or shorter than 32 characters! "
                "Using an insecure fallback — set ENCRYPTION_KEY in .env.",
                stacklevel=1,
            )
            raw_key = raw_key or "default-UNSAFE-encryption-key-please-change"

        kdf = PBKDF2HMAC(
            algorithm=hashes.SHA256(),
            length=32,
            salt=_ENCRYPTION_KDF_SALT,
            # FIX: OWASP 2023 recommends ≥600 000 iterations for PBKDF2-SHA256.
            # Previous value (100 000) was the 2015 standard and is now too weak.
            iterations=600_000,
        )
        derived = base64.urlsafe_b64encode(kdf.derive(raw_key.encode()))
        self._fernet = Fernet(derived)

    # ------------------------------------------------------------------
    # Public encryption / decryption API
    # ------------------------------------------------------------------

    def encrypt(self, plaintext: str) -> str:
        """Encrypt a string value and return a Base64-encoded ciphertext."""
        if not plaintext:
            return plaintext
        return self._fernet.encrypt(plaintext.encode()).decode()  # type: ignore[union-attr]

    def decrypt(self, ciphertext: str) -> str:
        """
        Decrypt a Fernet ciphertext.
        Returns the original value as-is when decryption fails (legacy / unencrypted data).
        """
        if not ciphertext:
            return ciphertext
        try:
            return self._fernet.decrypt(ciphertext.encode()).decode()  # type: ignore[union-attr]
        except Exception:
            # Gracefully handle plaintext legacy rows that were never encrypted
            return ciphertext

    def encrypt_email(self, email: str) -> str:
        """Normalise and encrypt an e-mail address for storage."""
        return self.encrypt(email.lower().strip())

    def decrypt_email(self, encrypted_email: str) -> str:
        """Decrypt a stored e-mail address."""
        return self.decrypt(encrypted_email)

    def hash_for_search(self, value: str) -> str:
        """
        Produce a deterministic SHA-256 hash of a value.

        Allows indexed lookups on encrypted columns (e.g. find-by-email)
        without decrypting every row.
        """
        if not value:
            return ""
        return hashlib.sha256(value.lower().strip().encode()).hexdigest()


class EncryptedFieldMixin:
    """
    SQLAlchemy model mixin for transparent field-level encryption.

    Subclasses declare which fields are encrypted via ``_encrypted_fields``:
        class MyModel(Base, EncryptedFieldMixin):
            _encrypted_fields = ["email", "phone"]
    """

    _encrypted_fields: list = []

    def __setattr__(self, name: str, value: object) -> None:
        if name in self._encrypted_fields and isinstance(value, str) and value:
            value = EncryptionService().encrypt(value)
        super().__setattr__(name, value)

    def get_decrypted(self, field_name: str) -> Optional[str]:
        """Return the decrypted value of an encrypted field."""
        encrypted_value = getattr(self, field_name, None)
        if encrypted_value:
            return EncryptionService().decrypt(encrypted_value)
        return None
