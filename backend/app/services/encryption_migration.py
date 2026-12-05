"""Migration and verification utility for AES-256-GCM encryption at rest.

Supports:
- Encrypting legacy plaintext resumes on disk without silent deletion
  (verifies decrypted SHA-256 == plaintext SHA-256 before atomic replacement).
- Re-encrypting resumes/OAuth tokens during key rotation.
- Encrypting legacy plaintext OAuth tokens in ``user_integrations``.
- Verifying every stored resume and integration record decrypts cleanly.
"""

from __future__ import annotations

import argparse
import hashlib
import os
import sys
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

from sqlalchemy.orm import Session

from .. import models
from ..config import settings
from ..core.encryption import (
    EncryptionError,
    active_resume_key_id,
    decrypt_oauth_secret,
    decrypt_resume_bytes,
    encrypt_oauth_secret,
    encrypt_resume_bytes,
    is_encrypted_resume,
    is_encrypted_secret,
    resume_key_id,
)
from ..db.session import SessionLocal


@dataclass
class MigrationSummary:
    resumes_checked: int = 0
    resumes_migrated: int = 0
    resumes_rotated: int = 0
    resumes_missing: int = 0
    resumes_failed: int = 0
    oauth_checked: int = 0
    oauth_migrated: int = 0
    oauth_rotated: int = 0
    oauth_failed: int = 0


def _resolve_resume_path(relative_path: str, user_id: int) -> Optional[Path]:
    if not relative_path:
        return None
    root = settings.artifacts_path.resolve()
    candidate = (root / relative_path).resolve()
    user_root = (root / "resumes" / str(user_id)).resolve()
    if user_root not in candidate.parents:
        return None
    return candidate


def migrate_resumes_at_rest(
    db: Session,
    *,
    rotate: bool = False,
    dry_run: bool = False,
) -> MigrationSummary:
    summary = MigrationSummary()
    active_kid = active_resume_key_id()
    rows = db.query(models.Resume).filter(models.Resume.is_deleted != True).all()  # noqa: E712

    for row in rows:
        summary.resumes_checked += 1
        path = _resolve_resume_path(row.file_path, row.user_id)
        if path is None or not path.is_file():
            summary.resumes_missing += 1
            continue

        raw = path.read_bytes()
        if not is_encrypted_resume(raw):
            plaintext = raw
            action = "migrate"
        elif rotate and resume_key_id(raw) != active_kid:
            try:
                plaintext = decrypt_resume_bytes(raw, row.user_id)
            except EncryptionError:
                summary.resumes_failed += 1
                continue
            action = "rotate"
        else:
            # Verify existing encrypted blob decrypts cleanly for the owning user.
            try:
                decrypt_resume_bytes(raw, row.user_id)
            except EncryptionError:
                summary.resumes_failed += 1
            continue

        if dry_run:
            if action == "migrate":
                summary.resumes_migrated += 1
            else:
                summary.resumes_rotated += 1
            continue

        expected_sha = hashlib.sha256(plaintext).hexdigest()
        encrypted = encrypt_resume_bytes(plaintext, row.user_id)
        verified_plain = decrypt_resume_bytes(encrypted, row.user_id)
        if hashlib.sha256(verified_plain).hexdigest() != expected_sha:
            summary.resumes_failed += 1
            continue

        tmp = path.parent / f".{path.name}.{uuid.uuid4().hex}.mig"
        try:
            flags = os.O_WRONLY | os.O_CREAT | os.O_TRUNC | getattr(os, "O_BINARY", 0)
            fd = os.open(str(tmp), flags, 0o600)
            try:
                view = memoryview(encrypted)
                written = 0
                while written < len(encrypted):
                    written += os.write(fd, view[written:])
            finally:
                os.close(fd)
            os.replace(tmp, path)
            try:
                path.parent.chmod(0o700)
                path.chmod(0o600)
            except OSError:
                pass
            if action == "migrate":
                summary.resumes_migrated += 1
            else:
                summary.resumes_rotated += 1
        except Exception:
            tmp.unlink(missing_ok=True)
            summary.resumes_failed += 1

    return summary


def migrate_oauth_tokens_at_rest(
    db: Session,
    *,
    rotate: bool = False,
    dry_run: bool = False,
) -> MigrationSummary:
    summary = MigrationSummary()
    rows = db.query(models.UserIntegration).filter(models.UserIntegration.is_deleted != True).all()  # noqa: E712

    for row in rows:
        summary.oauth_checked += 1
        changed = False
        rotated = False
        for field in ("access_token", "refresh_token", "credentials_json"):
            val = getattr(row, field, None)
            if not val:
                continue
            if not is_encrypted_secret(val):
                plain = val
                enc = encrypt_oauth_secret(
                    plain, user_id=row.user_id, platform=row.platform, field=field
                )
                if decrypt_oauth_secret(enc, user_id=row.user_id, platform=row.platform, field=field) != plain:
                    summary.oauth_failed += 1
                    continue
                if not dry_run:
                    setattr(row, field, enc)
                changed = True
            else:
                try:
                    plain = decrypt_oauth_secret(
                        val, user_id=row.user_id, platform=row.platform, field=field
                    )
                except EncryptionError:
                    summary.oauth_failed += 1
                    continue
                if rotate:
                    enc = encrypt_oauth_secret(
                        plain, user_id=row.user_id, platform=row.platform, field=field
                    )
                    if not dry_run and enc != val:
                        setattr(row, field, enc)
                        rotated = True
        if changed:
            summary.oauth_migrated += 1
        elif rotated:
            summary.oauth_rotated += 1

    if not dry_run and (summary.oauth_migrated or summary.oauth_rotated):
        db.commit()
    return summary


def main(argv: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="JobPilot encryption-at-rest migration & verification tool")
    parser.add_argument("--migrate", action="store_true", help="Encrypt plaintext resumes and OAuth tokens")
    parser.add_argument("--rotate", action="store_true", help="Re-encrypt records using the active key")
    parser.add_argument("--verify", action="store_true", help="Verify decryption of all stored records")
    parser.add_argument("--dry-run", action="store_true", help="Report actions without modifying files or DB")
    args = parser.parse_args(argv)

    db = SessionLocal()
    try:
        res_sum = migrate_resumes_at_rest(
            db,
            rotate=args.rotate,
            dry_run=args.dry_run or (args.verify and not args.migrate and not args.rotate),
        )
        oauth_sum = migrate_oauth_tokens_at_rest(
            db,
            rotate=args.rotate,
            dry_run=args.dry_run or (args.verify and not args.migrate and not args.rotate),
        )
    finally:
        db.close()

    print(
        f"Resumes: checked={res_sum.resumes_checked} migrated={res_sum.resumes_migrated} "
        f"rotated={res_sum.resumes_rotated} missing={res_sum.resumes_missing} failed={res_sum.resumes_failed}"
    )
    print(
        f"OAuth: checked={oauth_sum.oauth_checked} migrated={oauth_sum.oauth_migrated} "
        f"rotated={oauth_sum.oauth_rotated} failed={oauth_sum.oauth_failed}"
    )
    return 1 if (res_sum.resumes_failed or oauth_sum.oauth_failed) else 0


if __name__ == "__main__":
    sys.exit(main())
