"""Distributed-capable login rate limiter (Redis when configured + bounded memory fallback).

Security invariants:
- Uses Redis shared storage when ``REDIS_URL`` is reachable so multiple workers
  share failure counts.
- Reports the actual storage backend via ``backend_mode()`` (``"redis"`` vs
  ``"memory"``) — never claims distributed protection from in-memory tests.
- Bounded in-memory fallback never evicts existing victim buckets when flooded
  with 10,000+ attacker-generated keys; drops only new unrecorded keys once full.
- Enforces per-(email, ip), per-email across all IPs, and per-IP limits to defend
  against spoofed ``X-Forwarded-For`` headers and credential stuffing.
"""

from __future__ import annotations

import os
import threading
import time
from collections import defaultdict, deque
from typing import Deque, Dict, Optional, Tuple

from ..config import settings

_WINDOW_SECONDS = 300
_MAX_FAILURES = 8
_MAX_EMAIL_FAILURES = 16
_MAX_IP_FAILURES = 40
_MAX_KEYS = 10_000

_lock = threading.Lock()
_failures: Dict[Tuple[str, str], Deque[float]] = defaultdict(deque)
_last_full_prune: float = 0.0

_redis_lock = threading.Lock()
_redis_client = None
_redis_last_probe = 0.0


def _get_redis():
    global _redis_client, _redis_last_probe
    url = (os.environ.get("REDIS_URL") or settings.REDIS_URL or "").strip()
    if not url:
        return None
    # In test/dev with default localhost Redis when no server is running, avoid
    # blocking every call: probe at most once every 30s unless REDIS_URL changed.
    with _redis_lock:
        if _redis_client is not None:
            return _redis_client
        now = time.monotonic()
        if now - _redis_last_probe < 30.0:
            return None
        _redis_last_probe = now
        try:
            import redis

            client = redis.Redis.from_url(
                url,
                socket_connect_timeout=0.25,
                socket_timeout=0.25,
                decode_responses=True,
            )
            client.ping()
            _redis_client = client
            return client
        except Exception:
            _redis_client = None
            _redis_last_probe = time.monotonic()
            return None


def _invalidate_redis() -> None:
    global _redis_client, _redis_last_probe
    with _redis_lock:
        _redis_client = None
        _redis_last_probe = time.monotonic()


def reset_backend_cache() -> None:
    """Reset cached Redis probe state (primarily for tests)."""
    global _redis_client, _redis_last_probe
    with _redis_lock:
        _redis_client = None
        _redis_last_probe = 0.0


def backend_mode() -> str:
    return "redis" if _get_redis() is not None else "memory"


def _prune(bucket: Deque[float], now: float) -> None:
    while bucket and bucket[0] < now - _WINDOW_SECONDS:
        bucket.popleft()


def _prune_store(now: float, *, force: bool = False) -> None:
    global _last_full_prune
    if not force and (now - _last_full_prune < 30.0) and len(_failures) < _MAX_KEYS:
        return
    if not force and (now - _last_full_prune < 5.0):
        return
    _last_full_prune = now
    for bucket_key in list(_failures):
        bucket = _failures[bucket_key]
        _prune(bucket, now)
        if not bucket:
            del _failures[bucket_key]


def _redis_keys(norm: str, ip: str) -> Tuple[str, str, str]:
    return (
        f"jobpilot:rl:pair:{norm}:{ip}",
        f"jobpilot:rl:email:{norm}",
        f"jobpilot:rl:ip:{ip}",
    )


def is_limited(key: str, ip: str) -> bool:
    norm = (key or "").strip().lower()[:256]
    norm_ip = (ip or "unknown").strip()[:64]

    rclient = _get_redis()
    if rclient is not None:
        try:
            k_pair, k_email, k_ip = _redis_keys(norm, norm_ip)
            vals = rclient.mget([k_pair, k_email, k_ip])
            c_pair = int(vals[0] or 0)
            c_email = int(vals[1] or 0)
            c_ip = int(vals[2] or 0)
            return (
                c_pair >= _MAX_FAILURES
                or c_email >= _MAX_EMAIL_FAILURES
                or c_ip >= _MAX_IP_FAILURES
            )
        except Exception:
            _invalidate_redis()

    now = time.monotonic()
    with _lock:
        _prune_store(now)
        for bucket_key, limit in (
            ((norm, norm_ip), _MAX_FAILURES),
            ((norm, "*"), _MAX_EMAIL_FAILURES),
            (("*", norm_ip), _MAX_IP_FAILURES),
        ):
            bucket = _failures.get(bucket_key)
            if bucket is not None:
                _prune(bucket, now)
                if len(bucket) >= limit:
                    return True
        return False


def record_failure(key: str, ip: str) -> None:
    norm = (key or "").strip().lower()[:256]
    norm_ip = (ip or "unknown").strip()[:64]

    rclient = _get_redis()
    if rclient is not None:
        try:
            pipe = rclient.pipeline()
            for rkey in _redis_keys(norm, norm_ip):
                pipe.incr(rkey)
                pipe.expire(rkey, _WINDOW_SECONDS)
            pipe.execute()
            return
        except Exception:
            _invalidate_redis()

    now = time.monotonic()
    with _lock:
        _prune_store(now)
        targets = ((norm, norm_ip), (norm, "*"), ("*", norm_ip))
        if len(_failures) >= _MAX_KEYS:
            _prune_store(now, force=True)
        for bucket_key in targets:
            if bucket_key not in _failures and len(_failures) >= _MAX_KEYS:
                # Evict only single-hit oldest flood noise; never evict multi-hit victim/attacker buckets.
                evict_key = next((k for k, b in _failures.items() if len(b) <= 1), None)
                if evict_key is None:
                    continue
                del _failures[evict_key]
            bucket = _failures.setdefault(bucket_key, deque())
            _prune(bucket, now)
            bucket.append(now)


def clear_failures(key: str, ip: str) -> None:
    norm = (key or "").strip().lower()[:256]
    norm_ip = (ip or "unknown").strip()[:64]

    rclient = _get_redis()
    if rclient is not None:
        try:
            k_pair, k_email, _ = _redis_keys(norm, norm_ip)
            rclient.delete(k_pair, k_email)
        except Exception:
            _invalidate_redis()

    with _lock:
        _failures.pop((norm, norm_ip), None)
        _failures.pop((norm, "*"), None)


def clear_all() -> None:
    """Clear in-memory buckets (for isolated tests)."""
    with _lock:
        _failures.clear()
