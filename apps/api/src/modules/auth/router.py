from typing import Any

from fastapi import (
    APIRouter,
    Depends,
    File,
    HTTPException,
    Request,
    Response,
    UploadFile,
)
from sqlalchemy.orm import Session

from src.core.auth_cookies import (
    get_or_create_device_id,
    read_refresh_cookie,
    set_auth_cookies,
    set_device_id_cookie,
    set_refresh_cookie_only,
)
from src.core.auth_logout import perform_logout
from src.core.config import settings
from src.core.database import get_db
from src.core.dependencies import get_current_user, require_superadmin
from src.core.rate_limit import rate_limit_dependency
from src.core.session_meta import get_session_context
from src.modules.auth.schemas import (
    AccountRecoveryRequest,
    AccountRecoveryVerify,
    LoginRequest,
    LoginResponse,
    ProfileUpdate,
    RecoverApplicantRequest,
    RecoverApplicantResponse,
    RefreshRequest,
    RefreshResponse,
    RegisterAdminRequest,
    RegisterApplicantRequest,
)
from src.repositories.auth_repository import AuthRepository
from src.services.auth_service import AuthService

router = APIRouter()


def get_auth_service(db: Session = Depends(get_db)) -> AuthService:
    repo = AuthRepository(db)
    return AuthService(repo)


@router.post("/recovery/request")
def request_account_recovery(
    body: AccountRecoveryRequest,
    service: AuthService = Depends(get_auth_service),
    _: None = Depends(rate_limit_dependency("account_recovery")),
):
    return service.request_account_recovery(body.identifier)


@router.post("/recovery/verify")
def verify_account_recovery(
    body: AccountRecoveryVerify,
    service: AuthService = Depends(get_auth_service),
    _: None = Depends(rate_limit_dependency("account_recovery")),
):
    return service.verify_account_recovery(body.identifier, body.code)


def _cookie_secure(request: Request) -> bool:
    if settings.cookie_secure:
        return True
    forwarded = (request.headers.get("x-forwarded-proto") or "").lower()
    return forwarded == "https"


@router.post("/login", response_model=LoginResponse)
def login(
    body: LoginRequest,
    request: Request,
    response: Response,
    service: AuthService = Depends(get_auth_service),
    _: None = Depends(rate_limit_dependency("login")),
):
    ctx = get_session_context(request)
    device_id = get_or_create_device_id(request)
    ctx["device_id"] = device_id
    result = service.login(body.username, body.password, ctx)
    secure = _cookie_secure(request)
    set_device_id_cookie(response, device_id, secure=secure)
    set_auth_cookies(
        response,
        request,
        access_token=result["access_token"],
        refresh_token=result.get("refresh_token"),
        secure=secure,
        access_max_age=settings.jwt_expiry_hours * 60 * 60,
        refresh_max_age=settings.jwt_refresh_expiry_days * 24 * 60 * 60,
    )
    return result


@router.post("/refresh", response_model=RefreshResponse)
def refresh(
    request: Request,
    response: Response,
    body: RefreshRequest | None = None,
    service: AuthService = Depends(get_auth_service),
):
    refresh_token = read_refresh_cookie(request)
    if not refresh_token and body and body.refresh_token:
        refresh_token = body.refresh_token
    if not refresh_token:
        import logging

        logging.getLogger("ptdarrahman.auth").warning(
            "Refresh missing cookie (app=%s, cookie_keys=%s)",
            request.headers.get("x-client-app") or "-",
            list(request.cookies.keys()),
        )
        raise HTTPException(status_code=401, detail="Refresh token missing")
    result = service.refresh(refresh_token, get_session_context(request))
    set_auth_cookies(
        response,
        request,
        access_token=result["access_token"],
        refresh_token=result.get("refresh_token"),
        secure=_cookie_secure(request),
        access_max_age=settings.jwt_expiry_hours * 60 * 60,
        refresh_max_age=int(
            result.get("refresh_max_age")
            or settings.jwt_refresh_expiry_days * 24 * 60 * 60
        ),
    )
    return result


@router.post("/logout")
async def logout(
    request: Request,
    response: Response,
    service: AuthService = Depends(get_auth_service),
):
    await perform_logout(
        request,
        response,
        service,
        secure=_cookie_secure(request),
    )
    return {"message": "Logged out successfully"}


@router.get("/me")
def get_me(
    request: Request,
    response: Response,
    user: dict[str, Any] = Depends(get_current_user),
    service: AuthService = Depends(get_auth_service),
):
    extended = service.touch_session(user.get("session_id"))
    if extended:
        raw_refresh = read_refresh_cookie(request)
        if raw_refresh:
            set_refresh_cookie_only(
                response,
                request,
                refresh_token=raw_refresh,
                secure=_cookie_secure(request),
                refresh_max_age=settings.jwt_refresh_expiry_days * 24 * 60 * 60,
            )
    return service.get_me(user, touch=False)


@router.get("/sessions")
def list_sessions(
    user: dict[str, Any] = Depends(get_current_user),
    service: AuthService = Depends(get_auth_service),
):
    """Daftar sesi perangkat yang masih aktif untuk user yang login."""
    return service.list_sessions(user)


@router.delete("/sessions/others")
def revoke_other_sessions(
    user: dict[str, Any] = Depends(get_current_user),
    service: AuthService = Depends(get_auth_service),
):
    """Akhiri semua sesi perangkat lain kecuali sesi saat ini."""
    return service.revoke_other_sessions(user)


@router.delete("/sessions/{session_id}")
def revoke_session(
    session_id: str,
    user: dict[str, Any] = Depends(get_current_user),
    service: AuthService = Depends(get_auth_service),
):
    """Akhiri satu sesi perangkat lain (sesi saat ini tidak dapat diakhiri)."""
    return service.revoke_session(user, session_id)


@router.put("/profile")
def update_profile(
    body: ProfileUpdate,
    user: dict[str, Any] = Depends(get_current_user),
    service: AuthService = Depends(get_auth_service),
):
    data = body.model_dump(exclude_unset=True)
    return service.update_profile(user, data)


@router.post("/register-applicant")
def register_applicant(
    body: RegisterApplicantRequest,
    request: Request,
    service: AuthService = Depends(get_auth_service),
    _: None = Depends(rate_limit_dependency("register_applicant")),
):
    from src.core.security import validate_password

    validate_password(body.password)
    return service.register_applicant(body.model_dump(), get_session_context(request))


@router.post("/register")
def register_admin(
    body: RegisterAdminRequest,
    user: dict[str, Any] = Depends(require_superadmin),
    service: AuthService = Depends(get_auth_service),
):
    from src.core.security import validate_password

    validate_password(body.password)
    return service.register_admin(body.model_dump())


@router.post("/recover-applicant", response_model=RecoverApplicantResponse)
def recover_applicant(
    body: RecoverApplicantRequest,
    service: AuthService = Depends(get_auth_service),
    _: None = Depends(rate_limit_dependency("recover_applicant")),
):
    return service.recover_applicant(body.nik, body.birth_date)


@router.post("/upload")
async def upload(
    request: Request,
    user: dict[str, Any] = Depends(get_current_user),
    file: UploadFile = File(...),
):
    import uuid

    from src.core.database import create_record
    from src.core.uploads import upload_file

    record_id = str(uuid.uuid4())
    result = await upload_file(file, record_id)
    record = create_record(
        "file_uploads",
        {
            "id": record_id,
            "uploaded_by": user["id"],
            "original_name": result.original_name,
            "stored_name": result.storage_path.split("/")[-1],
            "mime_type": result.mime_type,
            "size_bytes": result.size_bytes,
            "storage_path": result.storage_path,
            "public_url": result.public_url,
            "data": result.data,
        },
    )
    url = result.public_url
    if url.startswith("/"):
        url = f"{request.base_url}{url.lstrip('/')}"
    return {"url": url, "id": record.get("id")}
