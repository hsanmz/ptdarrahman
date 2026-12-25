"""
apps/api/src/core/cache.py

Shared Redis client + helpers untuk:
  - User-session cache  (kurangi N+1 DB query di get_current_user)
  - Rate limiter store  (sliding-window, shared across all worker processes)

Koneksi dibuat sekali (lazy singleton) via get_redis().
Jika Redis tidak tersedia saat startup, aplikasi tetap jalan —
cache/rate-limit fallback ke no-op / in-process fallback, dan
get_redis() berhenti mencoba konek selama `redis_retry_cooldown` detik.
"""

from __future__ import annotations

import json
import logging
import time
from typing import Any, cast

from redis import Redis  # type: ignore[import-untyped]

from src.core.config import settings

logger = logging.getLogger(__name__)

_redis: Redis | None = None  # type: ignore[type-arg]
_redis_retry_at: float = 0.0


def get_redis() -> Redis | None:  # type: ignore[type-arg]
    """Return a Redis client, or None if Redis is unavailable.

    The client is created once and reused. After a failed connect we stay
    "down" for `settings.redis_retry_cooldown` seconds and answer None straight
    away, so a Redis outage costs one timed-out dial per cooldown window
    instead of one per request.
    """
    global _redis, _redis_retry_at
    if _redis is not None:
        return _redis
    if time.monotonic() < _redis_retry_at:
        return None
    try:
        client: Redis = Redis.from_url(  # type: ignore[type-arg]
            settings.redis_url,
            decode_responses=True,
            socket_connect_timeout=2,
            socket_timeout=2,
            retry_on_timeout=False,
        )
        client.ping()
        _redis = client
        _redis_retry_at = 0.0
        logger.info("Redis connected: %s", settings.redis_url)
    except Exception as exc:
        _redis = None
        _redis_retry_at = time.monotonic() + settings.redis_retry_cooldown
        logger.warning(
            "Redis unavailable (%s) — cache/rate-limit degraded for %ss",
            exc,
            settings.redis_retry_cooldown,
        )
    return _redis


# ── User-session cache ─────────────────────────────────────────────────────────

_SESSION_PREFIX = "usr:"


def cache_user(user_id: str, user: dict[str, Any]) -> None:
    """Simpan dict user ke Redis dengan TTL dari settings.user_cache_ttl."""
    r = get_redis()
    if r is None:
        return
    try:
        r.setex(
            f"{_SESSION_PREFIX}{user_id}",
            settings.user_cache_ttl,
            json.dumps(user, default=str),
        )
    except Exception:
        pass  # cache miss is acceptable


def get_cached_user(user_id: str) -> dict[str, Any] | None:
    """Return cached user dict, or None on cache miss / Redis down."""
    r = get_redis()
    if r is None:
        return None
    try:
        raw = cast(Any, r.get(f"{_SESSION_PREFIX}{user_id}"))
        if raw:
            data = json.loads(raw)
            if isinstance(data, dict):
                return data
    except Exception:
        pass
    return None


def invalidate_user_cache(user_id: str) -> None:
    """Hapus cache user (panggil setelah update profil / permission)."""
    r = get_redis()
    if r is None:
        return
    try:
        r.delete(f"{_SESSION_PREFIX}{user_id}")
    except Exception:
        pass


# ── Redis sliding-window rate limiter ─────────────────────────────────────────

_RL_PREFIX = "rl:"


def redis_rate_limit(key: str, limit: int, window_seconds: int) -> tuple[bool, int]:
    """
    Sliding-window rate limit via Redis sorted set.

    Returns (allowed: bool, retry_after_seconds: int).
    Falls back to (True, 0) if Redis is unavailable (fail-open).
    """
    r = get_redis()
    if r is None:
        # Redis down → fail-open (jangan block semua user)
        return True, 0

    rkey = f"{_RL_PREFIX}{key}"
    now = time.time()
    window_start = now - window_seconds

    try:
        pipe = r.pipeline()
        # Hapus entries di luar window
        pipe.zremrangebyscore(rkey, "-inf", window_start)
        # Hitung sisa entries dalam window
        pipe.zcard(rkey)
        # Tambah entry baru (score = timestamp)
        pipe.zadd(rkey, {str(now): now})
        # Set TTL agar key dibersihkan otomatis
        pipe.expire(rkey, window_seconds + 1)
        results = pipe.execute()

        count_before_add = int(results[1])
        if count_before_add >= limit:
            # Ambil timestamp entry tertua untuk hitung retry-after
            oldest_entries = cast(Any, r.zrange(rkey, 0, 0, withscores=True))
            if oldest_entries:
                oldest_ts = float(oldest_entries[0][1])
                retry_after = max(1, int(window_seconds - (now - oldest_ts)))
            else:
                retry_after = window_seconds
            # Batalkan penambahan entry yang baru saja kita tambahkan
            r.zrem(rkey, str(now))
            return False, retry_after

        return True, 0
    except Exception as exc:
        logger.warning("Redis rate-limit error (%s) — fail-open", exc)
        return True, 0


# ── Session revocation blacklist ─────────────────────────────────────────────

_REVOKED_SESSION_PREFIX = "revoked_sid:"


def blacklist_session(session_id: str, ttl_seconds: int = 86400) -> None:
    """Catat session_id yang di-revoke ke Redis dengan TTL (default 24 jam)."""
    if not session_id:
        return
    r = get_redis()
    if r is None:
        return
    try:
        r.setex(f"{_REVOKED_SESSION_PREFIX}{session_id}", max(60, ttl_seconds), "1")
    except Exception as exc:
        logger.warning("Gagal blacklist session di Redis: %s", exc)


def is_session_blacklisted(session_id: str) -> bool:
    """Cek apakah session_id telah di-revoke (blacklisted)."""
    if not session_id:
        return False
    r = get_redis()
    if r is None:
        return False
    try:
        return bool(r.exists(f"{_REVOKED_SESSION_PREFIX}{session_id}"))
    except Exception:
        return False


# ── Refresh token rotation grace window ──────────────────────────────────────

_RT_GRACE_PREFIX = "rt_grace:"


def set_refresh_rotation_grace(
    old_token_hash: str, new_session_id: str, ttl_seconds: int = 30
) -> None:
    """Simpan pemetaan sementara token lama -> sesi baru setelah rotasi.

    Mencegah tab/request paralel yang masih membawa refresh token lama
    langsung gagal 401 dan memaksa user login ulang.
    """
    if not old_token_hash or not new_session_id:
        return
    r = get_redis()
    if r is None:
        return
    try:
        r.setex(
            f"{_RT_GRACE_PREFIX}{old_token_hash}",
            max(5, ttl_seconds),
            new_session_id,
        )
    except Exception as exc:
        logger.warning("Gagal menyimpan refresh grace di Redis: %s", exc)


def get_refresh_rotation_grace(old_token_hash: str) -> str | None:
    """Ambil id sesi baru jika token lama baru saja dirotasi (grace window)."""
    if not old_token_hash:
        return None
    r = get_redis()
    if r is None:
        return None
    try:
        value = cast(Any, r.get(f"{_RT_GRACE_PREFIX}{old_token_hash}"))
        return str(value) if value else None
    except Exception:
        return None
