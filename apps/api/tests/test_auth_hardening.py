"""Regression tests for auth hardening fixes across /auth and /companyprofile/auth."""

import uuid
from collections.abc import Generator
from datetime import datetime, timedelta
from unittest.mock import MagicMock
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient

from src.core.config import settings
from src.core.database import create_record, execute_raw
from src.core.security import hash_password, verify_token
from src.main import app
from src.services.auth_service import AuthService

WIB = ZoneInfo("Asia/Jakarta")


@pytest.fixture(scope="module")
def client() -> Generator[TestClient, None, None]:
    with TestClient(app) as c:
        yield c


def _extract_max_age(set_cookie_header: str) -> int | None:
    for part in set_cookie_header.split(";"):
        part = part.strip()
        if part.lower().startswith("max-age="):
            return int(part.split("=", 1)[1])
    return None


def test_coerce_dt_treats_naive_datetime_as_wib() -> None:
    service = AuthService(MagicMock())
    naive = datetime(2026, 5, 1, 10, 0, 0)
    coerced = service._coerce_dt(naive)
    assert coerced is not None
    assert coerced.tzinfo == WIB
    assert coerced.utcoffset() == timedelta(hours=7)


def test_refresh_cookie_max_age_matches_config(client: TestClient) -> None:
    assert settings.jwt_refresh_expiry_days == 30
    expected_refresh = settings.jwt_refresh_expiry_days * 24 * 60 * 60
    expected_access = settings.jwt_expiry_hours * 60 * 60

    resp = client.post(
        "/auth/login",
        json={"username": "superadmin", "password": "SuperAdmin123!."},
    )
    assert resp.status_code == 200, resp.text
    access_cookies = [
        c for c in resp.headers.get_list("set-cookie") if c.startswith("access_token=")
    ]
    assert access_cookies, "access_token cookie missing"
    assert _extract_max_age(access_cookies[0]) == expected_access
    refresh_cookies = [
        c for c in resp.headers.get_list("set-cookie") if c.startswith("refresh_token=")
    ]
    assert refresh_cookies, "refresh_token cookie missing"
    assert _extract_max_age(refresh_cookies[0]) == expected_refresh

    resp_refresh = client.post("/auth/refresh", json={})
    assert resp_refresh.status_code == 200, resp_refresh.text
    access_cookies_2 = [
        c
        for c in resp_refresh.headers.get_list("set-cookie")
        if c.startswith("access_token=")
    ]
    assert access_cookies_2
    assert _extract_max_age(access_cookies_2[0]) == expected_access
    refresh_cookies_2 = [
        c
        for c in resp_refresh.headers.get_list("set-cookie")
        if c.startswith("refresh_token=")
    ]
    assert refresh_cookies_2
    assert _extract_max_age(refresh_cookies_2[0]) == expected_refresh

    resp_cp = client.post(
        "/companyprofile/auth/login",
        json={"username": "superadmin", "password": "SuperAdmin123!."},
        headers={"X-Client-App": "companyprofile"},
    )
    assert resp_cp.status_code == 200, resp_cp.text
    cp_access_cookies = [
        c
        for c in resp_cp.headers.get_list("set-cookie")
        if c.startswith("cp_access_token=")
    ]
    assert cp_access_cookies
    assert _extract_max_age(cp_access_cookies[0]) == expected_access
    cp_cookies = [
        c
        for c in resp_cp.headers.get_list("set-cookie")
        if c.startswith("cp_refresh_token=")
    ]
    assert cp_cookies
    assert _extract_max_age(cp_cookies[0]) == expected_refresh


def test_app_scoped_cookies_are_isolated_across_all_three_apps() -> None:
    """Logging into or out of one app must never clobber another app's cookies."""
    with TestClient(app) as c:
        r_sa = c.post(
            "/auth/login",
            json={"username": "superadmin", "password": "SuperAdmin123!."},
            headers={"X-Client-App": "superadmin"},
        )
        assert r_sa.status_code == 200, r_sa.text
        r_ppdb = c.post(
            "/auth/login",
            json={"username": "superadmin", "password": "SuperAdmin123!."},
            headers={"X-Client-App": "ppdb"},
        )
        assert r_ppdb.status_code == 200, r_ppdb.text
        r_cp = c.post(
            "/companyprofile/auth/login",
            json={"username": "superadmin", "password": "SuperAdmin123!."},
            headers={"X-Client-App": "companyprofile"},
        )
        assert r_cp.status_code == 200, r_cp.text

        # All 3 apps have distinct cookies in the same browser jar
        assert "sa_access_token" in c.cookies
        assert "ppdb_access_token" in c.cookies
        assert "cp_access_token" in c.cookies

        # SSE query param ?app= works without X-Client-App header
        assert c.get("/auth/me?app=companyprofile").status_code == 200

        # Logging out of superadmin does NOT log out ppdb or companyprofile
        assert (
            c.post(
                "/auth/logout", json={}, headers={"X-Client-App": "superadmin"}
            ).status_code
            == 200
        )
        assert (
            c.get("/auth/me", headers={"X-Client-App": "superadmin"}).status_code == 401
        )
        assert c.get("/auth/me", headers={"X-Client-App": "ppdb"}).status_code == 200
        assert (
            c.get(
                "/companyprofile/auth/me",
                headers={"X-Client-App": "companyprofile"},
            ).status_code
            == 200
        )


def test_refresh_rotation_grace_window_allows_concurrent_old_token(monkeypatch) -> None:
    from src.core import cache as cache_mod
    from src.core.security import generate_refresh_token
    from src.models.auth import RefreshToken, User

    grace_store: dict[str, str] = {}
    monkeypatch.setattr(
        cache_mod,
        "set_refresh_rotation_grace",
        lambda old_h, sid, ttl_seconds=30: grace_store.__setitem__(old_h, sid),
    )
    monkeypatch.setattr(
        cache_mod,
        "get_refresh_rotation_grace",
        lambda old_h: grace_store.get(old_h),
    )

    old_raw, old_hash, old_exp = generate_refresh_token()
    old_rt = RefreshToken(
        id="sess-old",
        user_id="user-grace",
        token_hash=old_hash,
        expires_at=old_exp,
        revoked=False,
        created_at=datetime.now(WIB),
    )
    active_user = User(
        id="user-grace",
        username="grace_user",
        password_hash="hash",
        user_type="applicant",
        is_active=True,
        created_at=datetime.now(WIB),
        updated_at=datetime.now(WIB),
    )
    created_tokens: dict[str, RefreshToken] = {}

    repo = MagicMock()
    repo.get_refresh_token.side_effect = (
        lambda h: old_rt if h == old_hash and not created_tokens else None
    )
    repo.get_user_by_id.return_value = active_user
    repo.get_role_by_id.return_value = None
    repo.get_page_and_crud_permissions.return_value = ([], [])
    repo.get_applicant_by_user_id.return_value = None

    def _create_rt(rt: RefreshToken) -> RefreshToken:
        created_tokens[rt.id] = rt
        return rt

    repo.create_refresh_token.side_effect = _create_rt
    query_mock = MagicMock()
    repo.db.query.return_value = query_mock
    query_mock.filter.return_value = query_mock
    query_mock.first.side_effect = lambda: next(iter(created_tokens.values()), None)
    query_mock.delete.return_value = 0

    svc = AuthService(repo)
    first = svc.refresh(old_raw)
    assert first["access_token"]
    assert first["refresh_token"]

    second = svc.refresh(old_raw)
    assert second["access_token"]
    assert second["refresh_token"] is None


def test_superadmin_app_header_rejects_non_superadmin_without_orphan_session(
    client: TestClient,
) -> None:
    role_id = execute_raw("SELECT id FROM roles WHERE name = 'Admin PPDB' LIMIT 1")[0][
        "id"
    ]
    uid = f"sa_guard_{uuid.uuid4().hex[:8]}"
    uname = f"non_sa_{uuid.uuid4().hex[:6]}"
    create_record(
        "users",
        {
            "id": uid,
            "username": uname,
            "password_hash": hash_password("StrongPass123"),
            "email": f"{uname}@example.com",
            "phone": "",
            "full_name": "Non Superadmin",
            "role_id": role_id,
            "user_type": "admin",
            "is_active": 1,
            "avatar_url": "",
            "failed_login_attempts": 0,
        },
    )
    try:
        resp = client.post(
            "/auth/login",
            json={"username": uname, "password": "StrongPass123"},
            headers={"X-Client-App": "superadmin"},
        )
        assert resp.status_code == 403, resp.text
        rows = execute_raw(
            "SELECT id FROM refresh_tokens WHERE user_id = :uid", {"uid": uid}
        )
        assert rows == []
    finally:
        execute_raw("DELETE FROM refresh_tokens WHERE user_id = :uid", {"uid": uid})
        execute_raw("DELETE FROM users WHERE id = :uid", {"uid": uid})


def test_cp_login_denied_cleans_up_refresh_token(client: TestClient) -> None:
    role_id = execute_raw("SELECT id FROM roles WHERE name = 'Admin PPDB' LIMIT 1")[0][
        "id"
    ]
    uid = f"cp_deny_{uuid.uuid4().hex[:8]}"
    uname = f"no_cp_{uuid.uuid4().hex[:6]}"
    create_record(
        "users",
        {
            "id": uid,
            "username": uname,
            "password_hash": hash_password("StrongPass123"),
            "email": f"{uname}@example.com",
            "phone": "",
            "full_name": "PPDB Only Admin",
            "role_id": role_id,
            "user_type": "admin",
            "is_active": 1,
            "avatar_url": "",
            "failed_login_attempts": 0,
        },
    )
    try:
        resp = client.post(
            "/companyprofile/auth/login",
            json={"username": uname, "password": "StrongPass123"},
            headers={"X-Client-App": "companyprofile"},
        )
        assert resp.status_code == 403, resp.text
        rows = execute_raw(
            "SELECT id FROM refresh_tokens WHERE user_id = :uid", {"uid": uid}
        )
        assert rows == []
    finally:
        execute_raw("DELETE FROM refresh_tokens WHERE user_id = :uid", {"uid": uid})
        execute_raw("DELETE FROM users WHERE id = :uid", {"uid": uid})


def test_cp_profile_password_change_validates_and_keeps_current_session() -> None:
    role_id = execute_raw("SELECT id FROM roles WHERE name = 'Admin PPDB' LIMIT 1")[0][
        "id"
    ]
    uid = f"cp_prof_{uuid.uuid4().hex[:8]}"
    uname = f"cp_prof_{uuid.uuid4().hex[:6]}"
    create_record(
        "users",
        {
            "id": uid,
            "username": uname,
            "password_hash": hash_password("StrongPass123"),
            "email": f"{uname}@example.com",
            "phone": "",
            "full_name": "Profile Test User",
            "role_id": role_id,
            "user_type": "admin",
            "is_active": 1,
            "avatar_url": "",
            "failed_login_attempts": 0,
        },
    )
    try:
        with TestClient(app) as c1, TestClient(app) as c2:
            r1 = c1.post(
                "/auth/login",
                json={"username": uname, "password": "StrongPass123"},
            )
            assert r1.status_code == 200, r1.text
            r2 = c2.post(
                "/auth/login",
                json={"username": uname, "password": "StrongPass123"},
            )
            assert r2.status_code == 200, r2.text

            # Weak password rejected
            weak = c1.put(
                "/companyprofile/auth/profile",
                json={"old_password": "StrongPass123", "new_password": "weak"},
            )
            assert weak.status_code == 400, weak.text

            # Strong password accepted; keeps current session, revokes other session
            ok = c1.put(
                "/companyprofile/auth/profile",
                json={
                    "old_password": "StrongPass123",
                    "new_password": "NewStrongPass456",
                },
            )
            assert ok.status_code == 200, ok.text

            assert c1.get("/companyprofile/auth/me").status_code == 200
            rows = execute_raw(
                "SELECT id FROM refresh_tokens WHERE user_id = :uid", {"uid": uid}
            )
            assert len(rows) == 1
    finally:
        execute_raw("DELETE FROM refresh_tokens WHERE user_id = :uid", {"uid": uid})
        execute_raw("DELETE FROM users WHERE id = :uid", {"uid": uid})


def test_cp_delete_other_sessions_endpoint_exists() -> None:
    role_id = execute_raw("SELECT id FROM roles WHERE name = 'Admin PPDB' LIMIT 1")[0][
        "id"
    ]
    uid = f"cp_sess_{uuid.uuid4().hex[:8]}"
    uname = f"cp_sess_{uuid.uuid4().hex[:6]}"
    create_record(
        "users",
        {
            "id": uid,
            "username": uname,
            "password_hash": hash_password("StrongPass123"),
            "email": f"{uname}@example.com",
            "phone": "",
            "full_name": "Sessions Test User",
            "role_id": role_id,
            "user_type": "admin",
            "is_active": 1,
            "avatar_url": "",
            "failed_login_attempts": 0,
        },
    )
    try:
        with TestClient(app) as c1, TestClient(app) as c2:
            assert (
                c1.post(
                    "/auth/login",
                    json={"username": uname, "password": "StrongPass123"},
                ).status_code
                == 200
            )
            assert (
                c2.post(
                    "/auth/login",
                    json={"username": uname, "password": "StrongPass123"},
                ).status_code
                == 200
            )
            res = c1.delete("/companyprofile/auth/sessions/others")
            assert res.status_code == 200, res.text
            rows = execute_raw(
                "SELECT id FROM refresh_tokens WHERE user_id = :uid", {"uid": uid}
            )
            assert len(rows) == 1
    finally:
        execute_raw("DELETE FROM refresh_tokens WHERE user_id = :uid", {"uid": uid})
        execute_raw("DELETE FROM users WHERE id = :uid", {"uid": uid})


def test_register_admin_issues_token_with_sid(client: TestClient) -> None:
    resp = client.post(
        "/auth/login",
        json={"username": "superadmin", "password": "SuperAdmin123!."},
    )
    assert resp.status_code == 200
    uname = f"new_adm_{uuid.uuid4().hex[:6]}"
    uid = None
    try:
        reg = client.post(
            "/auth/register",
            json={
                "username": uname,
                "email": f"{uname}@example.com",
                "password": "StrongPass123",
                "user_type": "admin",
            },
        )
        assert reg.status_code == 200, reg.text
        body = reg.json()
        uid = body["user"]["id"]
        assert body.get("refresh_token")
        payload = verify_token(body["access_token"])
        assert payload is not None
        assert payload.get("sid")
        rows = execute_raw(
            "SELECT id FROM refresh_tokens WHERE id = :sid", {"sid": payload["sid"]}
        )
        assert len(rows) == 1
    finally:
        if uid:
            execute_raw("DELETE FROM refresh_tokens WHERE user_id = :uid", {"uid": uid})
            execute_raw("DELETE FROM users WHERE id = :uid", {"uid": uid})
