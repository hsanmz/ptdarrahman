from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
    Request,
)
from pydantic import BaseModel
from sqlalchemy.orm import Session

from src.core.database import get_db
from src.core.dependencies import (
    AccessLevel,
    get_current_user,
    require_module_access,
)
from src.repositories.payment_repository import PaymentRepository
from src.services.payment_service import PaymentService

router = APIRouter()


def get_payment_service(db: Session = Depends(get_db)) -> PaymentService:
    repo = PaymentRepository(db)
    return PaymentService(repo)


# Konsisten dengan modul lain: hormati superadmin, role is_superadmin,
# override per-user, dan permission role.
require_payment_admin = require_module_access("ppdb", AccessLevel.CRUD)
require_payment_read = require_module_access("ppdb", AccessLevel.READ)


@router.get("/transactions")
def get_transactions(
    page: int = Query(1),
    perPage: int = Query(20),
    status: str | None = Query(None),
    user: dict = Depends(require_payment_read),
    service: PaymentService = Depends(get_payment_service),
):
    return service.get_transactions(page, perPage, status)


class CreateQRISPayload(BaseModel):
    payment_type: str = "form"
    amount: int | None = None


@router.post("/create-qris")
def create_qris(
    payload: CreateQRISPayload,
    user: dict = Depends(get_current_user),
    service: PaymentService = Depends(get_payment_service),
):
    if payload.payment_type != "form":
        raise HTTPException(
            status_code=400,
            detail="Hanya pembayaran formulir ('form') yang didukung.",
        )
    return service.create_qris_transaction(user["id"], "form", payload.amount)


@router.get("/active-transaction")
def get_active_transaction(
    user: dict = Depends(get_current_user),
    service: PaymentService = Depends(get_payment_service),
):
    return service.get_active_transaction(user["id"])


@router.post("/transactions/{id}/sync-status")
def sync_transaction_status(
    id: str,
    user: dict = Depends(get_current_user),
    service: PaymentService = Depends(get_payment_service),
):
    return service.sync_transaction_status(id, user["id"])


@router.post("/transactions/{id}/cancel")
def cancel_transaction(
    id: str,
    user: dict = Depends(get_current_user),
    service: PaymentService = Depends(get_payment_service),
):
    return service.cancel_transaction(id, user["id"])


@router.get("/receipt/{id}")
def get_receipt(
    id: str,
    token: str | None = Query(None),
    user: dict = Depends(get_current_user),
    service: PaymentService = Depends(get_payment_service),
):
    return service.get_receipt(id, token=token, user_id=user["id"])


@router.get("/public-receipt/{id}")
def get_public_receipt(
    id: str,
    token: str | None = Query(None),
    service: PaymentService = Depends(get_payment_service),
):
    return service.get_public_receipt(id)


@router.get("/my-transaction")
def get_my_transaction(
    user: dict = Depends(get_current_user),
    service: PaymentService = Depends(get_payment_service),
):
    return service.get_my_transaction(user["id"])


@router.put("/transactions/{id}/confirm")
def confirm_payment(
    id: str,
    user: dict = Depends(require_payment_admin),
    service: PaymentService = Depends(get_payment_service),
):
    return service.confirm_payment(id, user["id"])


@router.put("/transactions/{id}/cancel-confirm")
def cancel_confirm_payment(
    id: str,
    user: dict = Depends(require_payment_admin),
    service: PaymentService = Depends(get_payment_service),
):
    return service.cancel_confirm_payment(id)


@router.get("/applicants/{applicant_id}/transactions")
def get_applicant_transactions(
    applicant_id: str,
    user: dict = Depends(require_payment_read),
    service: PaymentService = Depends(get_payment_service),
):
    return service.get_applicant_transactions(applicant_id)


async def _read_json_body(request: Request) -> dict:
    try:
        payload = await request.json()
    except Exception as exc:
        raise HTTPException(
            status_code=400, detail="Body webhook bukan JSON yang valid"
        ) from exc
    if not isinstance(payload, dict):
        raise HTTPException(
            status_code=400, detail="Body webhook harus berupa objek JSON"
        )
    return payload


@router.post("/webhook")
@router.post("/invoice")
async def payment_webhook(
    request: Request,
    service: PaymentService = Depends(get_payment_service),
):
    """
    Webhook pembayaran formulir PPDB resmi Xendit untuk verifikasi pembayaran real-time.
    """
    payload = await _read_json_body(request)
    callback_token = request.headers.get("x-callback-token")
    return service.process_xendit_webhook(payload, callback_token=callback_token)

