"""App-scoped auth cookie helpers.

In production (shared API subdomain like ``api.domain.com``) as well as on
``localhost`` / raw ``IP:port``, browsers share cookies across apps unless
cookie names differ. Each frontend identifies itself via ``X-Client-App`` (or
``?app=`` for ``EventSource``, which cannot set custom headers).

Callers that do not send an app identifier keep using the default
``access_token`` / ``refresh_token`` cookies for backward compatibility.
"""

import re
from uuid import uuid4

from fastapi import Request, Response

APP_COOKIE_PREFIXES: dict[str, str] = {
    "superadmin": "sa_",
    "ppdb": "ppdb_",
    "companyprofile": "cp_",
}

DEFAULT_ACCESS_COOKIE = "access_token"
DEFAULT_REFRESH_COOKIE = "refresh_token"
DEVICE_ID_COOKIE = "ptd_device_id"
DEVICE_ID_MAX_AGE = 365 * 24 * 60 * 60  # 1 tahun
_DEVICE_ID_RE = re.compile(r"^[A-Za-z0-9_-]{8,64}$")


def resolve_client_app(request: Request) -> str:
    app = (request.headers.get("x-client-app") or "").strip().lower()
    if app in APP_COOKIE_PREFIXES:
        return app
    scope = getattr(request, "scope", None)
    if scope is None or "query_string" in scope:
        query_app = (request.query_params.get("app") or "").strip().lower()
        if query_app in APP_COOKIE_PREFIXES:
            return query_app
    return ""


def get_cookie_names(request: Request) -> tuple[str, str]:
    app = resolve_client_app(request)
    prefix = APP_COOKIE_PREFIXES.get(app, "")
    return f"{prefix}{DEFAULT_ACCESS_COOKIE}", f"{prefix}{DEFAULT_REFRESH_COOKIE}"


def read_access_cookie(request: Request) -> str | None:
    access_name, _ = get_cookie_names(request)
    return request.cookies.get(access_name)


def read_refresh_cookie(request: Request) -> str | None:
    _, refresh_name = get_cookie_names(request)
    return request.cookies.get(refresh_name)


def get_or_create_device_id(request: Request) -> str:
    """Ambil cookie ``ptd_device_id`` dari browser, atau buat UUID baru jika belum ada."""
    raw = (request.cookies.get(DEVICE_ID_COOKIE) or "").strip()
    if raw and _DEVICE_ID_RE.match(raw):
        return raw
    return str(uuid4())


def set_device_id_cookie(response: Response, device_id: str, *, secure: bool) -> None:
    """Simpan identitas browser persisten (non-sensitif, tidak dihapus saat logout)."""
    response.set_cookie(
        key=DEVICE_ID_COOKIE,
        value=device_id,
        path="/",
        httponly=True,
        samesite="lax",
        secure=secure,
        max_age=DEVICE_ID_MAX_AGE,
    )


def set_refresh_cookie_only(
    response: Response,
    request: Request,
    *,
    refresh_token: str,
    secure: bool,
    refresh_max_age: int,
) -> None:
    """Perbarui Max-Age cookie refresh_token saja (dipakai saat sliding idle di /me)."""
    _, refresh_name = get_cookie_names(request)
    response.set_cookie(
        key=refresh_name,
        value=refresh_token,
        path="/",
        httponly=True,
        samesite="lax",
        secure=secure,
        max_age=refresh_max_age,
    )


def set_auth_cookies(
    response: Response,
    request: Request,
    *,
    access_token: str,
    refresh_token: str | None,
    secure: bool,
    access_max_age: int,
    refresh_max_age: int,
) -> None:
    access_name, refresh_name = get_cookie_names(request)
    response.set_cookie(
        key=access_name,
        value=access_token,
        path="/",
        httponly=True,
        samesite="lax",
        secure=secure,
        max_age=access_max_age,
    )
    if refresh_token:
        response.set_cookie(
            key=refresh_name,
            value=refresh_token,
            path="/",
            httponly=True,
            samesite="lax",
            secure=secure,
            max_age=refresh_max_age,
        )


def delete_auth_cookies(
    response: Response,
    request: Request,
    *,
    secure: bool,
) -> None:
    access_name, refresh_name = get_cookie_names(request)
    for name in (access_name, refresh_name):
        response.delete_cookie(
            key=name,
            path="/",
            httponly=True,
            samesite="lax",
            secure=secure,
        )
