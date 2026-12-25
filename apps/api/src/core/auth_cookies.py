"""App-scoped auth cookie helpers.

In production (shared API subdomain like ``api.domain.com``) as well as on
``localhost`` / raw ``IP:port``, browsers share cookies across apps unless
cookie names differ. Each frontend identifies itself via ``X-Client-App`` (or
``?app=`` for ``EventSource``, which cannot set custom headers).

Callers that do not send an app identifier keep using the default
``access_token`` / ``refresh_token`` cookies for backward compatibility.
"""

from fastapi import Request, Response

APP_COOKIE_PREFIXES: dict[str, str] = {
    "superadmin": "sa_",
    "ppdb": "ppdb_",
    "companyprofile": "cp_",
}

DEFAULT_ACCESS_COOKIE = "access_token"
DEFAULT_REFRESH_COOKIE = "refresh_token"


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
