"""Authenticated AES-256-GCM encryption at rest for resumes and OAuth tokens.

Security invariants:
- Uses ``cryptography.hazmat.primitives.ciphers.aead.AESGCM`` (256-bit keys, 96-bit random nonces).
- Separate dedicated keys per domain (``RESUME_ENCRYPTION_KEY`` and ``OAUTH_ENCRYPTION_KEY``).
- Never reuses or equals the JWT ``SECRET_KEY``.
- Supports safe key rotation via ``*_PREVIOUS_KEYS`` (comma-separated ``kid=key`` or ``key`` entries).
- Binds ciphertext to ownership metadata via Associated Authenticated Data (AAD).
- Fails closed in deployed environments when keys are missing, weak, or equal to ``SECRET_KEY``.
"""

from __future__ import annotations

import base64
import binascii
import hashlib
import os
import secrets
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from ..config import settings

_NON_PROD_ENVS = {"development", "dev", "test", "testing", "local"}
_RESUME_MAGIC = b"JPR1"
_OAUTH_PREFIX = "enc:v1:"
_NONCE_LEN = 12


class EncryptionError(RuntimeError):
    """Raised when encryption/decryption fails or configuration is invalid."""


class EncryptionConfigError(EncryptionError):
    """Raised when encryption keys are missing, weak, or violate isolation rules."""


def _is_deployed_env() -> bool:
    env = (os.environ.get("ENVIRONMENT") or settings.ENVIRONMENT or "development").strip().lower()
    return env not in _NON_PROD_ENVS


def _decode_raw_key(raw_key: str) -> bytes:
    cleaned = raw_key.strip()
    if not cleaned:
        raise EncryptionConfigError("Encryption key cannot be empty")
    # 64-hex-char 32-byte key
    if len(cleaned) == 64:
        try:
            decoded = bytes.fromhex(cleaned)
            if len(decoded) == 32:
                return decoded
        except ValueError:
            pass
    # Standard or urlsafe base64 32-byte key
    padded = cleaned + ("=" * (-len(cleaned) % 4))
    for candidate in (padded, padded.replace("-", "+").replace("_", "/")):
        try:
            decoded = base64.b64decode(candidate, validate=True)
            if len(decoded) == 32:
                return decoded
        except (binascii.Error, ValueError):
            pass
    # High-entropy passphrase (>= 32 bytes UTF-8) domain-separated via SHA-256
    encoded = cleaned.encode("utf-8")
    if len(encoded) >= 32:
        return hashlib.sha256(encoded).digest()
    raise EncryptionConfigError(
        "Encryption key must be a 32-byte base64/hex key or at least 32 characters"
    )


def _parse_key_entry(entry: str, default_kid: str) -> Tuple[str, bytes, str]:
    text = entry.strip()
    if "=" in text:
        kid, secret_part = text.split("=", 1)
        kid = kid.strip()
        secret_part = secret_part.strip()
        if not kid or len(kid) > 64 or ":" in kid:
            raise EncryptionConfigError("Invalid encryption key ID")
        return kid, _decode_raw_key(secret_part), secret_part
    if ":" in default_kid:
        raise EncryptionConfigError("Invalid encryption key ID")
    return default_kid, _decode_raw_key(text), text


def _dev_fallback_key(domain: str) -> bytes:
    """Dev/test-only fallback key stored outside git/JWT secret if env is unset."""
    if _is_deployed_env():
        raise EncryptionConfigError(
            f"{domain.upper()}_ENCRYPTION_KEY is required in deployed environments"
        )
    # Persist a dev-only local key in artifacts/.dev_keys so restarts remain compatible
    # without ever touching or reusing SECRET_KEY.
    key_dir = Path(settings.ARTIFACTS_DIR) / ".dev_keys"
    key_dir.mkdir(parents=True, exist_ok=True)
    try:
        key_dir.chmod(0o700)
    except OSError:
        pass
    key_file = key_dir / f"{domain}.key"
    if key_file.is_file():
        raw = key_file.read_text(encoding="utf-8").strip()
        if raw:
            return _decode_raw_key(raw)
    generated = base64.urlsafe_b64encode(secrets.token_bytes(32)).decode("ascii")
    key_file.write_text(generated, encoding="utf-8")
    try:
        key_file.chmod(0o600)
    except OSError:
        pass
    return _decode_raw_key(generated)


def _jwt_key_material() -> Tuple[str, Optional[bytes], Optional[bytes]]:
    jwt_secret = (os.environ.get("SECRET_KEY") or settings.SECRET_KEY or "").strip()
    if not jwt_secret:
        return "", None, None
    sha_digest = hashlib.sha256(jwt_secret.encode("utf-8")).digest()
    raw_bytes: Optional[bytes] = None
    try:
        raw_bytes = _decode_raw_key(jwt_secret)
    except EncryptionConfigError:
        raw_bytes = None
    return jwt_secret, sha_digest, raw_bytes


def _load_keyring(domain: str) -> Tuple[str, Dict[str, bytes]]:
    if domain == "resume":
        primary_raw = (os.environ.get("RESUME_ENCRYPTION_KEY") or settings.RESUME_ENCRYPTION_KEY or "").strip()
        prev_raw = (os.environ.get("RESUME_ENCRYPTION_PREVIOUS_KEYS") or settings.RESUME_ENCRYPTION_PREVIOUS_KEYS or "").strip()
    elif domain == "oauth":
        primary_raw = (os.environ.get("OAUTH_ENCRYPTION_KEY") or settings.OAUTH_ENCRYPTION_KEY or "").strip()
        prev_raw = (os.environ.get("OAUTH_ENCRYPTION_PREVIOUS_KEYS") or settings.OAUTH_ENCRYPTION_PREVIOUS_KEYS or "").strip()
    else:
        raise EncryptionConfigError(f"Unknown encryption domain: {domain}")

    jwt_secret, jwt_sha, jwt_decoded = _jwt_key_material()

    def _assert_not_jwt(raw_secret: str, kbytes: bytes, label: str) -> None:
        if not jwt_secret:
            return
        if raw_secret == jwt_secret or kbytes == jwt_sha or (jwt_decoded is not None and kbytes == jwt_decoded):
            raise EncryptionConfigError(f"{label} must never reuse JWT SECRET_KEY")

    keys: Dict[str, bytes] = {}
    if not primary_raw:
        primary_kid = "dev-v1"
        keys[primary_kid] = _dev_fallback_key(domain)
    else:
        primary_kid, primary_bytes, raw_secret = _parse_key_entry(primary_raw, "k1")
        _assert_not_jwt(raw_secret, primary_bytes, f"{domain.upper()}_ENCRYPTION_KEY")
        keys[primary_kid] = primary_bytes

    if prev_raw:
        for idx, item in enumerate(prev_raw.split(","), start=1):
            item = item.strip()
            if not item:
                continue
            kid, kbytes, raw_secret = _parse_key_entry(item, f"prev{idx}")
            if kid in keys:
                raise EncryptionConfigError(f"Duplicate {domain} encryption key ID: {kid}")
            _assert_not_jwt(raw_secret, kbytes, f"{domain.upper()}_ENCRYPTION_PREVIOUS_KEYS")
            keys[kid] = kbytes

    return primary_kid, keys


def validate_encryption_configuration() -> None:
    """Validate dedicated encryption keys (fail closed in deployed environments)."""
    r_kid, r_keys = _load_keyring("resume")
    o_kid, o_keys = _load_keyring("oauth")
    if r_keys[r_kid] == o_keys[o_kid]:
        raise EncryptionConfigError(
            "RESUME_ENCRYPTION_KEY and OAUTH_ENCRYPTION_KEY must be distinct cryptographic keys"
        )


def _resume_aad(user_id: int) -> bytes:
    return f"jobpilot:resume:v1:user:{user_id}".encode("utf-8")


def _oauth_aad(user_id: int, platform: str, field: str) -> bytes:
    return f"jobpilot:oauth:v1:user:{user_id}:platform:{platform}:field:{field}".encode("utf-8")


def is_encrypted_resume(blob: bytes) -> bool:
    return isinstance(blob, (bytes, bytearray)) and bytes(blob).startswith(_RESUME_MAGIC)


def encrypt_resume_bytes(plaintext: bytes, user_id: int) -> bytes:
    if not isinstance(plaintext, (bytes, bytearray)):
        raise EncryptionError("Resume plaintext must be bytes")
    kid, keys = _load_keyring("resume")
    kid_bytes = kid.encode("utf-8")
    if len(kid_bytes) > 64:
        raise EncryptionConfigError("Key ID too long")
    nonce = os.urandom(_NONCE_LEN)
    ct = AESGCM(keys[kid]).encrypt(nonce, bytes(plaintext), _resume_aad(user_id))
    return _RESUME_MAGIC + bytes([len(kid_bytes)]) + kid_bytes + nonce + ct


def decrypt_resume_bytes(blob: bytes, user_id: int) -> bytes:
    if not is_encrypted_resume(blob):
        raise EncryptionError("Resume file is not in encrypted JPR1 format")
    if len(blob) < len(_RESUME_MAGIC) + 1 + _NONCE_LEN + 16:
        raise EncryptionError("Encrypted resume payload is truncated")
    kid_len = blob[len(_RESUME_MAGIC)]
    header_end = len(_RESUME_MAGIC) + 1 + kid_len
    if kid_len == 0 or len(blob) < header_end + _NONCE_LEN + 16:
        raise EncryptionError("Encrypted resume header is malformed")
    try:
        kid = blob[len(_RESUME_MAGIC) + 1 : header_end].decode("utf-8", errors="strict")
    except UnicodeDecodeError as exc:
        raise EncryptionError("Malformed UTF-8 resume key ID") from exc
    nonce = blob[header_end : header_end + _NONCE_LEN]
    ct = blob[header_end + _NONCE_LEN :]
    _, keys = _load_keyring("resume")
    key = keys.get(kid)
    if key is None:
        raise EncryptionError(f"Unknown resume encryption key ID: {kid}")
    try:
        return AESGCM(key).decrypt(nonce, ct, _resume_aad(user_id))
    except InvalidTag as exc:
        raise EncryptionError("Resume decryption authentication failed") from exc


def resume_key_id(blob: bytes) -> Optional[str]:
    if not is_encrypted_resume(blob) or len(blob) < len(_RESUME_MAGIC) + 2:
        return None
    kid_len = blob[len(_RESUME_MAGIC)]
    end = len(_RESUME_MAGIC) + 1 + kid_len
    if kid_len == 0 or len(blob) < end:
        return None
    try:
        return blob[len(_RESUME_MAGIC) + 1 : end].decode("utf-8")
    except UnicodeDecodeError:
        return None


def active_resume_key_id() -> str:
    kid, _ = _load_keyring("resume")
    return kid


def is_encrypted_secret(value: Optional[str]) -> bool:
    return isinstance(value, str) and value.startswith(_OAUTH_PREFIX)


def encrypt_oauth_secret(
    plaintext: Optional[str], *, user_id: int, platform: str, field: str
) -> Optional[str]:
    if plaintext is None or plaintext == "":
        return plaintext
    kid, keys = _load_keyring("oauth")
    nonce = os.urandom(_NONCE_LEN)
    ct = AESGCM(keys[kid]).encrypt(
        nonce,
        plaintext.encode("utf-8"),
        _oauth_aad(user_id, platform, field),
    )
    b64_nonce = base64.urlsafe_b64encode(nonce).decode("ascii")
    b64_ct = base64.urlsafe_b64encode(ct).decode("ascii")
    return f"{_OAUTH_PREFIX}{kid}:{b64_nonce}:{b64_ct}"


def decrypt_oauth_secret(
    token_value: Optional[str], *, user_id: int, platform: str, field: str
) -> Optional[str]:
    if token_value is None or token_value == "":
        return token_value
    if not is_encrypted_secret(token_value):
        raise EncryptionError("OAuth secret is not encrypted")
    rest = token_value[len(_OAUTH_PREFIX) :]
    parts = rest.split(":", 2)
    if len(parts) != 3:
        raise EncryptionError("Malformed encrypted OAuth secret")
    kid, b64_nonce, b64_ct = parts
    _, keys = _load_keyring("oauth")
    key = keys.get(kid)
    if key is None:
        raise EncryptionError(f"Unknown OAuth encryption key ID: {kid}")
    try:
        nonce = base64.urlsafe_b64decode(b64_nonce)
        if len(nonce) != _NONCE_LEN or base64.urlsafe_b64encode(nonce).decode("ascii") != b64_nonce:
            raise EncryptionError("Malformed OAuth nonce")
        ct = base64.urlsafe_b64decode(b64_ct)
        plain = AESGCM(key).decrypt(nonce, ct, _oauth_aad(user_id, platform, field))
        return plain.decode("utf-8")
    except (ValueError, binascii.Error, InvalidTag) as exc:
        raise EncryptionError("OAuth secret decryption authentication failed") from exc
