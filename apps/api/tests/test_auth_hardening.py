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
    assert settings.jwt_refresh_expiry_days == 7
    assert settings.max_active_sessions_per_user == 10
    expected_refresh = settings.jwt_refresh_expiry_days * 24 * 60 * 60
    expected_access = settings.jwt_expiry_hours * 60 * 60

    resp = client.post(
        "/auth/login",
        json={"username": "superadmin", "password": "SuperAdmin123!."},
    )
    assert resp.status_code == 200, resp.text
    device_cookies = [
        c for c in resp.headers.get_list("set-cookie") if c.startswith("ptd_device_id=")
    ]
    assert device_cookies, "ptd_device_id cookie missing"
    assert _extract_max_age(device_cookies[0]) == 365 * 24 * 60 * 60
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
    refresh_max_age_2 = _extract_max_age(refresh_cookies_2[0])
    assert refresh_max_age_2 is not None
    assert abs(refresh_max_age_2 - expected_refresh) <= 5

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


def test_refresh_preserves_session_row_across_concurrent_calls() -> None:
    from src.core.security import generate_refresh_token
    from src.models.auth import RefreshToken, User

    raw, token_hash, exp = generate_refresh_token()
    stored_rt = RefreshToken(
        id="sess-stable",
        user_id="user-stable",
        token_hash=token_hash,
        expires_at=exp,
        revoked=False,
        created_at=datetime.now(WIB),
    )
    active_user = User(
        id="user-stable",
        username="stable_user",
        password_hash="hash",
        user_type="applicant",
        is_active=True,
        created_at=datetime.now(WIB),
        updated_at=datetime.now(WIB),
    )

    repo = MagicMock()
    repo.get_refresh_token.side_effect = (
        lambda h: stored_rt if h == token_hash else None
    )
    repo.get_user_by_id.return_value = active_user
    repo.get_role_by_id.return_value = None
    repo.get_page_and_crud_permissions.return_value = ([], [])
    repo.get_applicant_by_user_id.return_value = None

    svc = AuthService(repo)
    first = svc.refresh(raw)
    second = svc.refresh(raw)

    assert first["access_token"]
    assert second["access_token"]
    assert first["refresh_token"] == raw
    assert second["refresh_token"] == raw
    assert first["refresh_max_age"] == settings.jwt_refresh_expiry_days * 24 * 60 * 60
    assert second["refresh_max_age"] == settings.jwt_refresh_expiry_days * 24 * 60 * 60
    repo.db.delete.assert_not_called()
    repo.create_refresh_token.assert_not_called()


def test_sliding_idle_7_days_on_refresh_and_me_and_expires_after_idle() -> None:
    expected_max_age = settings.jwt_refresh_expiry_days * 24 * 60 * 60
    with TestClient(app) as c:
        login_res = c.post(
            "/auth/login",
            json={"username": "superadmin", "password": "SuperAdmin123!."},
            headers={"X-Client-App": "ppdb"},
        )
        assert login_res.status_code == 200, login_res.text
        uid = login_res.json()["user"]["id"]
        dev_id = c.cookies.get("ptd_device_id")
        assert dev_id

        # Ambil row sesi aktif untuk browser ini
        rows = execute_raw(
            "SELECT id, expires_at FROM refresh_tokens WHERE user_id = :uid AND device_id = :did",
            {"uid": uid, "did": dev_id},
        )
        assert len(rows) == 1
        sid = rows[0]["id"]

        # 1. Geser mundur expires_at ke 2 hari lagi -> GET /auth/me wajib memperpanjang ke +7 hari
        two_days = (datetime.now(WIB) + timedelta(days=2)).strftime("%Y-%m-%d %H:%M:%S")
        execute_raw(
            "UPDATE refresh_tokens SET expires_at = :exp, last_seen_at = :exp2 WHERE id = :sid",
            {
                "exp": two_days,
                "exp2": (datetime.now(WIB) - timedelta(hours=2)).strftime(
                    "%Y-%m-%d %H:%M:%S"
                ),
                "sid": sid,
            },
        )
        me1 = c.get("/auth/me", headers={"X-Client-App": "ppdb"})
        assert me1.status_code == 200, me1.text
        ref_cookies = [
            ck
            for ck in me1.headers.get_list("set-cookie")
            if ck.startswith("ppdb_refresh_token=")
        ]
        assert ref_cookies, "refresh cookie should slide on /me when >1h behind"
        assert _extract_max_age(ref_cookies[0]) == expected_max_age

        after_me1 = execute_raw(
            "SELECT expires_at FROM refresh_tokens WHERE id = :sid", {"sid": sid}
        )[0]["expires_at"]
        dt_after_me1 = datetime.fromisoformat(str(after_me1)).replace(tzinfo=WIB)
        assert (dt_after_me1 - datetime.now(WIB)).total_seconds() > 6.9 * 86400

        # 2. Panggil GET /auth/me lagi langsung -> throttled, tidak spam Set-Cookie
        me2 = c.get("/auth/me", headers={"X-Client-App": "ppdb"})
        assert me2.status_code == 200
        assert not [
            ck
            for ck in me2.headers.get_list("set-cookie")
            if ck.startswith("ppdb_refresh_token=")
        ]

        # 3. Geser mundur ke 1 hari lagi -> POST /auth/refresh wajib memperpanjang ke +7 hari
        one_day = (datetime.now(WIB) + timedelta(days=1)).strftime("%Y-%m-%d %H:%M:%S")
        execute_raw(
            "UPDATE refresh_tokens SET expires_at = :exp WHERE id = :sid",
            {"exp": one_day, "sid": sid},
        )
        ref = c.post("/auth/refresh", json={}, headers={"X-Client-App": "ppdb"})
        assert ref.status_code == 200, ref.text
        after_ref = execute_raw(
            "SELECT expires_at FROM refresh_tokens WHERE id = :sid", {"sid": sid}
        )[0]["expires_at"]
        dt_after_ref = datetime.fromisoformat(str(after_ref)).replace(tzinfo=WIB)
        assert (dt_after_ref - datetime.now(WIB)).total_seconds() > 6.9 * 86400

        # 4. Simulasi tidak aktif > 7 hari -> refresh wajib 401 & hapus permanen row
        past = (datetime.now(WIB) - timedelta(minutes=5)).strftime("%Y-%m-%d %H:%M:%S")
        execute_raw(
            "UPDATE refresh_tokens SET expires_at = :exp WHERE id = :sid",
            {"exp": past, "sid": sid},
        )
        expired_ref = c.post("/auth/refresh", json={}, headers={"X-Client-App": "ppdb"})
        assert expired_ref.status_code == 401
        assert "expired" in expired_ref.json()["detail"].lower()
        assert (
            execute_raw("SELECT id FROM refresh_tokens WHERE id = :sid", {"sid": sid})
            == []
        )


def test_device_id_deduplication_and_max_sessions_cap(monkeypatch) -> None:
    role_id = execute_raw("SELECT id FROM roles WHERE name = 'Admin PPDB' LIMIT 1")[0][
        "id"
    ]
    uid = f"dedupe_{uuid.uuid4().hex[:8]}"
    uname = f"dedupe_{uuid.uuid4().hex[:6]}"
    create_record(
        "users",
        {
            "id": uid,
            "username": uname,
            "password_hash": hash_password("StrongPass123"),
            "email": f"{uname}@example.com",
            "phone": "",
            "full_name": "Dedupe Test User",
            "role_id": role_id,
            "user_type": "admin",
            "is_active": 1,
            "avatar_url": "",
            "failed_login_attempts": 0,
        },
    )
    try:
        # 1. Browser yang sama login 2x di app yang sama -> tetap 1 row (lama terhapus)
        with TestClient(app) as c:
            r1 = c.post(
                "/auth/login",
                json={"username": uname, "password": "StrongPass123"},
                headers={"X-Client-App": "ppdb"},
            )
            assert r1.status_code == 200
            dev_a = c.cookies.get("ptd_device_id")
            assert dev_a

            r2 = c.post(
                "/auth/login",
                json={"username": uname, "password": "StrongPass123"},
                headers={"X-Client-App": "ppdb"},
            )
            assert r2.status_code == 200
            assert c.cookies.get("ptd_device_id") == dev_a

            rows = execute_raw(
                "SELECT id, app, device_id FROM refresh_tokens WHERE user_id = :uid",
                {"uid": uid},
            )
            assert len(rows) == 1
            assert rows[0]["device_id"] == dev_a

            # Logout TIDAK menghapus ptd_device_id
            assert (
                c.post(
                    "/auth/logout", json={}, headers={"X-Client-App": "ppdb"}
                ).status_code
                == 200
            )
            assert c.cookies.get("ptd_device_id") == dev_a
            assert (
                execute_raw(
                    "SELECT id FROM refresh_tokens WHERE user_id = :uid", {"uid": uid}
                )
                == []
            )

        # 2. Dua browser berbeda (device_id berbeda) di app yang sama -> 2 row terpisah
        with TestClient(app) as cb1, TestClient(app) as cb2:
            cb1.cookies.set("ptd_device_id", "device-browser-0001")
            cb2.cookies.set("ptd_device_id", "device-browser-0002")
            assert (
                cb1.post(
                    "/auth/login",
                    json={"username": uname, "password": "StrongPass123"},
                    headers={"X-Client-App": "ppdb"},
                ).status_code
                == 200
            )
            assert (
                cb2.post(
                    "/auth/login",
                    json={"username": uname, "password": "StrongPass123"},
                    headers={"X-Client-App": "ppdb"},
                ).status_code
                == 200
            )
            rows = execute_raw(
                "SELECT id FROM refresh_tokens WHERE user_id = :uid", {"uid": uid}
            )
            assert len(rows) == 2

        # 3. Batas maksimal sesi aktif per akun (uji dengan cap = 3 dari 5 device)
        monkeypatch.setattr(settings, "max_active_sessions_per_user", 3)
        for i in range(1, 6):
            with TestClient(app) as cd:
                cd.cookies.set("ptd_device_id", f"device-cap-0000{i}")
                assert (
                    cd.post(
                        "/auth/login",
                        json={"username": uname, "password": "StrongPass123"},
                        headers={"X-Client-App": "ppdb"},
                    ).status_code
                    == 200
                )
        remaining = execute_raw(
            "SELECT device_id FROM refresh_tokens WHERE user_id = :uid", {"uid": uid}
        )
        assert len(remaining) == 3
        assert {r["device_id"] for r in remaining} == {
            "device-cap-00003",
            "device-cap-00004",
            "device-cap-00005",
        }
    finally:
        execute_raw("DELETE FROM refresh_tokens WHERE user_id = :uid", {"uid": uid})
        execute_raw("DELETE FROM users WHERE id = :uid", {"uid": uid})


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
