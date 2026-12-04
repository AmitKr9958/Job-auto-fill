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
_MAX_KEYS = 10_000

_lock = threading.Lock()
_failures: Dict[Tuple[str, str], Deque[float]] = defaultdict(deque)


def _prune(bucket: Deque[float], now: float) -> None:
    while bucket and bucket[0] < now - _WINDOW_SECONDS:
        bucket.popleft()


def is_limited(key: str, ip: str) -> bool:
    now = time.monotonic()
    with _lock:
        bucket = _failures[(key.lower(), ip)]
        _prune(bucket, now)
        return len(bucket) >= _MAX_FAILURES


def record_failure(key: str, ip: str) -> None:
    now = time.monotonic()
    with _lock:
        if len(_failures) >= _MAX_KEYS:
            # Bound memory if an attacker rotates identifiers endlessly.
            _failures.pop(next(iter(_failures)))
        bucket = _failures[(key.lower(), ip)]
        _prune(bucket, now)
        bucket.append(now)


def clear_failures(key: str, ip: str) -> None:
    with _lock:
        _failures.pop((key.lower(), ip), None)
