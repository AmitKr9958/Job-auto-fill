"""Small in-process login throttle.

This is a defence-in-depth control for a single Render instance.  A multi-worker
or multi-instance deployment must move counters to Redis (the project already
carries a Redis dependency), but the fail-closed behaviour here is still useful
on the current free tier.
"""

from __future__ import annotations

import threading
import time
from collections import defaultdict, deque
from typing import Deque, Dict, Tuple

_WINDOW_SECONDS = 300
_MAX_FAILURES = 8
_MAX_EMAIL_FAILURES = 16
_MAX_KEYS = 10_000

_lock = threading.Lock()
_failures: Dict[Tuple[str, str], Deque[float]] = defaultdict(deque)


def _prune(bucket: Deque[float], now: float) -> None:
    while bucket and bucket[0] < now - _WINDOW_SECONDS:
        bucket.popleft()


def _prune_store(now: float) -> None:
    for bucket_key in list(_failures):
        bucket = _failures[bucket_key]
        _prune(bucket, now)
        if not bucket:
            del _failures[bucket_key]


def is_limited(key: str, ip: str) -> bool:
    now = time.monotonic()
    norm = key.lower()
    with _lock:
        _prune_store(now)
        bucket = _failures.get((norm, ip))
        if bucket is not None:
            _prune(bucket, now)
            if len(bucket) >= _MAX_FAILURES:
                return True
        # Defense against X-Forwarded-For spoofing: also bound failures per email across all IPs.
        email_bucket = _failures.get((norm, "*"))
        if email_bucket is not None:
            _prune(email_bucket, now)
            if len(email_bucket) >= _MAX_EMAIL_FAILURES:
                return True
        return False


def record_failure(key: str, ip: str) -> None:
    now = time.monotonic()
    norm = key.lower()
    with _lock:
        _prune_store(now)
        # Never evict existing auth buckets. If the bounded map is full, drop only
        # the new entries; the existing account/IP buckets stay protected.
        if len(_failures) >= _MAX_KEYS:
            return
        for bucket_key in ((norm, ip), (norm, "*")):
            bucket = _failures.setdefault(bucket_key, deque())
            _prune(bucket, now)
            bucket.append(now)


def clear_failures(key: str, ip: str) -> None:
    norm = key.lower()
    with _lock:
        _failures.pop((norm, ip), None)
        _failures.pop((norm, "*"), None)
