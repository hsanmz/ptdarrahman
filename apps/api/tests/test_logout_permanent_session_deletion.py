import asyncio
from datetime import datetime, timedelta
from unittest.mock import MagicMock
from zoneinfo import ZoneInfo

from starlette.requests import Request
from starlette.responses import Response

from src.core.auth_logout import perform_logout
from src.core.security import create_access_token, generate_refresh_token
from src.models.auth import RefreshToken
from src.services.auth_service import AuthService

WIB = ZoneInfo("Asia/Jakarta")


def _make_request(cookies: dict[str, str], headers: list[tuple[bytes, bytes]] | None = None):
    cookie_header = "; ".join(f"{k}={v}" for k, v in cookies.items()).encode()
    raw_headers = list(headers or [])
    if cookie_header:
        raw_headers.append((b"cookie", cookie_header))
    scope = {
        "type": "http",
        "method": "POST",
        "path": "/auth/logout",
        "headers": raw_headers,
    }
    return Request(scope)


def test_perform_logout_permanently_deletes_by_refresh_token_and_clears_cookies():
    raw_refresh, token_hash, expires_at = generate_refresh_token()
    stored = RefreshToken(
        id="sess-1",
        user_id="user-1",
        token_hash=token_hash,
        expires_at=expires_at,
        revoked=False,
        created_at=datetime.now(WIB),
    )

    repo = MagicMock()
    repo.get_refresh_token.return_value = stored
    query_mock = MagicMock()
    repo.db.query.return_value = query_mock
    query_mock.filter.return_value = query_mock
    query_mock.delete.return_value = 0

    service = AuthService(repo)
    req = _make_request({"refresh_token": raw_refresh})
    res = Response()

    asyncio.run(perform_logout(req, res, service, secure=True))

    repo.db.delete.assert_called_once_with(stored)
    repo.db.commit.assert_called()
    set_cookies = res.headers.getlist("set-cookie")
    assert any(c.startswith("access_token=") and "Max-Age=0" in c for c in set_cookies)
    assert any(c.startswith("refresh_token=") and "Max-Age=0" in c for c in set_cookies)


def test_perform_logout_deletes_session_by_access_token_sid_even_if_refresh_token_is_stale():
    access_token = create_access_token({"sub": "user-1", "sid": "sess-active"})

    repo = MagicMock()
    repo.get_refresh_token.return_value = None  # refresh_token stale/already rotated
    query_mock = MagicMock()
    repo.db.query.return_value = query_mock
    query_mock.filter.return_value = query_mock
    query_mock.delete.return_value = 1

    service = AuthService(repo)
    req = _make_request(
        {"refresh_token": "stale-token", "access_token": access_token}
    )
    res = Response()

    asyncio.run(perform_logout(req, res, service, secure=False))

    # Pastikan delete dipanggil pada query RefreshToken berdasarkan sid dari access_token
    assert query_mock.delete.called
    repo.db.commit.assert_called()


def test_revoke_all_user_sessions_permanently_deletes_all_rows():
    rt1 = RefreshToken(
        id="s1",
        user_id="user-1",
        token_hash="h1",
        expires_at=datetime.now(WIB) + timedelta(days=1),
        revoked=False,
    )
    repo = MagicMock()
    query_mock = MagicMock()
    repo.db.query.return_value = query_mock
    query_mock.filter.return_value = query_mock
    query_mock.all.return_value = [rt1]
    query_mock.delete.return_value = 1

    service = AuthService(repo)
    deleted = service.revoke_all_user_sessions("user-1")

    assert deleted == 1
    assert query_mock.delete.called
    repo.db.commit.assert_called_once()
