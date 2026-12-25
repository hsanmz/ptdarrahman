"""Shared HTTP logout helper for auth & companyprofile routers."""

from fastapi import Request, Response

from src.core.auth_cookies import (
    delete_auth_cookies,
    read_access_cookie,
    read_refresh_cookie,
)
from src.core.request_body import read_refresh_token
from src.core.security import verify_token
from src.services.auth_service import AuthService


async def perform_logout(
    request: Request,
    response: Response,
    service: AuthService,
    *,
    secure: bool,
) -> None:
    """Hapus sesi perangkat secara permanen saat logout dan bersihkan cookie.

    Menangani tiga sumber identitas sesi sekaligus (cookie ``refresh_token``,
    JSON body ``refresh_token``, serta ``sid`` pada ``access_token`` dari
    header ``Authorization`` atau cookie) sehingga sesi selalu terhapus permanen
    meski refresh token sudah terrotasi atau cookie tidak terkirim.
    """
    refresh_token = read_refresh_cookie(request)
    if not refresh_token:
        refresh_token = await read_refresh_token(request)

    if refresh_token:
        try:
            service.logout(refresh_token)
        except Exception:  # noqa: BLE001 - logout tetap lanjut walau token rusak
            pass

    try:
        auth_header = request.headers.get("authorization") or ""
        access_token = None
        if auth_header.lower().startswith("bearer "):
            access_token = auth_header.split(" ", 1)[1].strip()
        if not access_token:
            access_token = read_access_cookie(request)
        if access_token:
            payload = verify_token(access_token)
            if payload and payload.get("sub") and payload.get("sid"):
                service.revoke_session_by_id(payload["sub"], payload["sid"])
    except Exception:  # noqa: BLE001 - logout tetap lanjut walau token rusak
        pass

    delete_auth_cookies(response, request, secure=secure)
