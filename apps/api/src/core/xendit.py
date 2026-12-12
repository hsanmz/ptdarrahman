"""apps/api/src/core/xendit.py

Xendit Invoices API (v2) client + centralized response normalization.

Official documentation reference:
- Create Invoice: https://developers.xendit.co/api-reference/#create-invoice
- Get Invoice: https://developers.xendit.co/api-reference/#get-invoice
- Expire Invoice: https://developers.xendit.co/api-reference/#expire-invoice
- Webhook Verification (x-callback-token): https://developers.xendit.co/api-reference/#webhook-security

Homogenisasi error:
- ``XenditError``          → kegagalan pasti (ditolak gateway / kredensial
  belum diatur di production). Aman untuk tidak menyimpan transaksi.
- ``XenditUncertainError`` → hasil tidak pasti (timeout, 5xx, body rusak).
  Pemanggil harus melakukan rekonsiliasi, bukan menganggap gagal.
"""

from __future__ import annotations

import base64
import datetime
import hmac
import json
import logging
from dataclasses import dataclass, field
from typing import Any
from zoneinfo import ZoneInfo

import httpx

from src.core.config import settings

logger = logging.getLogger("ptdarrahman.xendit")
WIB = ZoneInfo("Asia/Jakarta")

XENDIT_API_BASE_URL = "https://api.xendit.co"
DEFAULT_INVOICE_DURATION_SECONDS = 30 * 24 * 60 * 60  # 30 hari
MIN_INVOICE_DURATION_SECONDS = 900  # 15 menit
MAX_INVOICE_DURATION_SECONDS = 365 * 24 * 60 * 60  # 1 tahun

# ── Canonical status provider ────────────────────────────────────────────────
STATUS_PENDING = "pending"
STATUS_COMPLETED = "completed"
STATUS_CANCELED = "canceled"
STATUS_UNKNOWN = "unknown"

_SUCCESS_STATUSES = {"paid", "settled", "succeeded", "completed", "success"}
_PENDING_STATUSES = {"pending", "active", "processing"}
_CANCELED_STATUSES = {
    "expired",
    "inactive",
    "failed",
    "voided",
    "cancel",
    "canceled",
    "cancelled",
}

_MAX_LOGGED_BODY = 500

_CHANNEL_LABELS: dict[str, str] = {
    "QRIS": "QRIS",
    "BCA": "BCA Virtual Account",
    "BRI": "BRI Virtual Account",
    "BNI": "BNI Virtual Account",
    "MANDIRI": "Mandiri Virtual Account",
    "BSI": "BSI Virtual Account",
    "PERMATA": "Permata Virtual Account",
    "CIMB": "CIMB Niaga Virtual Account",
    "BJB": "BJB Virtual Account",
    "SAHABAT_SAMPOERNA": "Sahabat Sampoerna VA",
    "OVO": "OVO",
    "DANA": "DANA",
    "SHOPEEPAY": "ShopeePay",
    "LINKAJA": "LinkAja",
    "ASTRAPAY": "AstraPay",
    "ALFAMART": "Alfamart",
    "INDOMARET": "Indomaret",
    "CREDIT_CARD": "Kartu Kredit/Debit",
}


class XenditError(Exception):
    """Kegagalan pasti dari gateway (permintaan ditolak / salah konfigurasi)."""

    def __init__(self, message: str, status_code: int = 502, details: Any = None):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.details = details


class XenditUncertainError(XenditError):
    """Hasil gateway tidak dapat dipastikan → wajib rekonsiliasi.

    Dipakai untuk timeout jaringan, respons 5xx, atau body yang tidak lengkap.
    Semantik penting: transaksi bisa saja sudah dibuat di sisi provider, jadi
    pemanggil TIDAK boleh menandainya gagal/expired tanpa verifikasi.
    """


@dataclass(frozen=True)
class CreateInvoiceResult:
    txn_id: str
    order_id: str | None
    amount: int | None
    invoice_url: str | None
    expired_at: str | None
    is_sandbox: bool
    raw: dict[str, Any] = field(repr=False)


# Alias untuk menjaga keterbacaan/kompatibilitas test
CreateTransactionResult = CreateInvoiceResult


@dataclass(frozen=True)
class InvoiceStatusResult:
    txn_id: str | None
    order_id: str | None
    amount: int | None
    paid_amount: int | None
    status: str  # canonical: pending | completed | canceled | unknown
    provider_status: str  # nilai mentah dari provider (lowercase)
    payment_method: str | None
    payment_channel: str | None
    invoice_url: str | None
    expired_at: str | None
    completed_at: str | None
    is_sandbox: bool
    raw: dict[str, Any] = field(repr=False)


TransactionStatusResult = InvoiceStatusResult


@dataclass(frozen=True)
class CancelInvoiceResult:
    confirmed: bool
    message: str | None
    raw: dict[str, Any] = field(repr=False)


CancelTransactionResult = CancelInvoiceResult


# ── Helpers normalisasi ─────────────────────────────────────────────────────


def _redact(text: str) -> str:
    """Buang kredensial dari teks yang akan di-log/di-request-detail."""
    for secret in (settings.xendit_secret_key, settings.xendit_webhook_token):
        if secret:
            text = text.replace(secret, "***")
    return text


def _safe_body(resp: httpx.Response | None) -> str:
    if resp is None:
        return ""
    try:
        text = resp.text or ""
    except Exception:
        return ""
    return _redact(text)[:_MAX_LOGGED_BODY]


def _safe_dump(value: Any) -> str:
    try:
        return _redact(json.dumps(value, default=str))[:_MAX_LOGGED_BODY]
    except Exception:
        return _redact(str(value))[:_MAX_LOGGED_BODY]


def _as_dict(value: Any) -> dict[str, Any] | None:
    return value if isinstance(value, dict) else None


def _as_str(value: Any) -> str | None:
    if value is None:
        return None
    text = str(value).strip()
    return text or None


def _as_int(value: Any) -> int | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        return int(float(value))
    except (TypeError, ValueError):
        return None


def _unwrap_response(raw: Any) -> dict[str, Any]:
    """Terima format datar Xendit maupun format objek bersarang ``data``."""
    data = _as_dict(raw)
    if data is None:
        raise XenditUncertainError(
            "Respons gateway bukan objek JSON yang valid",
            details=_safe_dump(raw),
        )
    nested = data.get("data")
    if isinstance(nested, dict):
        return nested
    return data


def _extract_error_message(resp: httpx.Response) -> str:
    """Ambil pesan error yang dapat dibaca dari respons 4xx Xendit."""
    try:
        body = resp.json()
    except Exception:
        return _safe_body(resp)

    if isinstance(body, dict):
        parts: list[str] = []
        code = _as_str(body.get("error_code"))
        msg = _as_str(body.get("message"))
        if code:
            parts.append(code)
        if msg:
            parts.append(msg)
        errors = body.get("errors")
        if isinstance(errors, list) and errors:
            first_err = errors[0]
            if isinstance(first_err, dict):
                err_msg = _as_str(first_err.get("message"))
                if err_msg and err_msg != msg:
                    parts.append(err_msg)
        if parts:
            return _redact(" - ".join(parts))[:_MAX_LOGGED_BODY]
    return _safe_body(resp)


def _format_id_mobile(phone: str | None) -> str | None:
    """Normalisasi nomor HP Indonesia ke format E.164 (+62...) untuk Xendit."""
    if not phone:
        return None
    digits = "".join(ch for ch in phone if ch.isdigit())
    if not digits:
        return None
    if digits.startswith("0"):
        digits = "62" + digits[1:]
    elif digits.startswith("8"):
        digits = "62" + digits
    if digits.startswith("62") and 9 <= len(digits) <= 15:
        return f"+{digits}"
    return None


def format_payment_channel(
    payment_method: str | None, payment_channel: str | None
) -> str:
    """Ubah payment_method/payment_channel Xendit menjadi label rapi untuk UI & kuitansi."""
    channel = _as_str(payment_channel)
    method = _as_str(payment_method)
    if channel:
        upper = channel.upper()
        if upper in _CHANNEL_LABELS:
            return _CHANNEL_LABELS[upper]
        if method and method.upper() in ("BANK_TRANSFER", "VIRTUAL_ACCOUNT"):
            return f"{upper} Virtual Account"
        return upper.replace("_", " ")
    if method:
        upper_m = method.upper()
        if upper_m in _CHANNEL_LABELS:
            return _CHANNEL_LABELS[upper_m]
        if upper_m == "QR_CODE":
            return "QRIS"
        return upper_m.replace("_", " ")
    return "Xendit Checkout"


def canonical_status(raw: Any) -> str:
    """Petakan status mentah Xendit ke himpunan kanonik internal."""
    value = str(raw or "").strip().lower()
    if value in _SUCCESS_STATUSES:
        return STATUS_COMPLETED
    if value in _CANCELED_STATUSES:
        return STATUS_CANCELED
    if value in _PENDING_STATUSES:
        return STATUS_PENDING
    return STATUS_UNKNOWN


def normalize_create_invoice_response(raw: Any) -> CreateInvoiceResult:
    """Normalisasi respons Create Invoice Xendit (POST /v2/invoices)."""
    data = _unwrap_response(raw)

    txn_id = _as_str(data.get("id") or data.get("txn_id"))
    if not txn_id:
        raise XenditUncertainError(
            "Respons create-invoice Xendit tidak memuat id",
            details=_safe_dump(raw),
        )

    invoice_url = _as_str(data.get("invoice_url") or data.get("payment_link"))
    amount = _as_int(data.get("amount"))
    expired_at = _as_str(
        data.get("expiry_date") or data.get("expires_at") or data.get("expired_at")
    )

    return CreateInvoiceResult(
        txn_id=txn_id,
        order_id=_as_str(
            data.get("external_id") or data.get("reference_id") or data.get("order_id")
        ),
        amount=amount,
        invoice_url=invoice_url,
        expired_at=expired_at,
        is_sandbox=bool(data.get("is_sandbox", not settings.xendit_is_production)),
        raw=data,
    )


def normalize_invoice_status_response(raw: Any) -> InvoiceStatusResult:
    """Normalisasi respons status Invoice Xendit (GET /v2/invoices/{id} atau webhook)."""
    data = _unwrap_response(raw)
    provider_status = _as_str(data.get("status") or data.get("payment_status"))
    if not provider_status:
        raise XenditUncertainError(
            "Respons status invoice Xendit tidak memuat field status",
            details=_safe_dump(raw),
        )

    return InvoiceStatusResult(
        txn_id=_as_str(data.get("id") or data.get("txn_id")),
        order_id=_as_str(
            data.get("external_id") or data.get("reference_id") or data.get("order_id")
        ),
        amount=_as_int(data.get("amount")),
        paid_amount=_as_int(data.get("paid_amount")),
        status=canonical_status(provider_status),
        provider_status=provider_status.lower(),
        payment_method=_as_str(data.get("payment_method")),
        payment_channel=_as_str(data.get("payment_channel")),
        invoice_url=_as_str(data.get("invoice_url") or data.get("payment_link")),
        expired_at=_as_str(
            data.get("expiry_date") or data.get("expires_at") or data.get("expired_at")
        ),
        completed_at=_as_str(
            data.get("paid_at")
            or data.get("updated")
            or data.get("created")
            or data.get("completed_at")
        ),
        is_sandbox=bool(data.get("is_sandbox", not settings.xendit_is_production)),
        raw=data,
    )


# ── Sandbox Deterministic Generator (hanya dev tanpa API key) ────────────────


def _sandbox_create_invoice_result(
    order_id: str,
    amount: int,
    duration_seconds: int = DEFAULT_INVOICE_DURATION_SECONDS,
) -> CreateInvoiceResult:
    """Mock respons Invoice Xendit deterministik untuk local dev/CI tanpa API key."""
    now = datetime.datetime.now(WIB)
    expired_at = now + datetime.timedelta(seconds=duration_seconds)
    txn_id = f"xendit-sandbox-{order_id}"
    base = settings.ppdb_frontend_url.rstrip("/")
    invoice_url = f"{base}/checkout?sandbox_invoice={order_id}"

    data = {
        "id": txn_id,
        "external_id": order_id,
        "amount": amount,
        "status": "PENDING",
        "currency": "IDR",
        "invoice_url": invoice_url,
        "created": now.isoformat(),
        "updated": now.isoformat(),
        "expiry_date": expired_at.isoformat(),
        "is_sandbox": True,
    }
    return normalize_create_invoice_response(data)


# ── Xendit Client ────────────────────────────────────────────────────────────


class XenditClient:
    def __init__(
        self,
        secret_key: str | None = None,
        webhook_token: str | None = None,
        is_production: bool | None = None,
    ):
        self.secret_key = (
            secret_key if secret_key is not None else settings.xendit_secret_key
        ).strip()
        self.webhook_token = (
            webhook_token
            if webhook_token is not None
            else settings.xendit_webhook_token
        ).strip()
        if is_production is not None:
            self.is_production = bool(is_production)
        elif self.secret_key.startswith("xnd_production_"):
            self.is_production = True
        elif self.secret_key.startswith("xnd_development_"):
            self.is_production = False
        else:
            self.is_production = bool(settings.xendit_is_production)
        self.base_url = XENDIT_API_BASE_URL

    @property
    def configured(self) -> bool:
        return bool(self.secret_key)

    def _auth_header(self) -> str:
        token = base64.b64encode(f"{self.secret_key}:".encode()).decode("utf-8")
        return f"Basic {token}"

    def _headers(self) -> dict[str, str]:
        headers = {
            "Content-Type": "application/json",
            "Accept": "application/json",
        }
        if self.secret_key:
            headers["Authorization"] = self._auth_header()
        return headers

    def _guard_unconfigured(self, action: str) -> None:
        """Production tidak boleh diam-diam memakai mode sandbox tanpa kredensial."""
        if self.secret_key:
            return
        if settings.is_production:
            raise XenditError(
                f"XENDIT_SECRET_KEY belum dikonfigurasi — {action} ditolak "
                "di mode production.",
                status_code=503,
            )
        logger.warning(
            "XENDIT_SECRET_KEY tidak diset — %s memakai mode sandbox "
            "(hanya untuk non-production).",
            action,
        )

    def verify_webhook_token(self, callback_token: str | None) -> bool:
        """Verifikasi header ``x-callback-token`` resmi Xendit."""
        if not self.webhook_token:
            if settings.is_production:
                return False
            return True
        if not callback_token:
            return False
        return hmac.compare_digest(
            self.webhook_token, str(callback_token).strip()
        )

    def create_invoice(
        self,
        order_id: str,
        amount: int,
        description: str = "Biaya Formulir Pendaftaran PPDB PTDARRAHMAN",
        customer_details: dict[str, Any] | None = None,
        duration_seconds: int = DEFAULT_INVOICE_DURATION_SECONDS,
        success_redirect_url: str | None = None,
        failure_redirect_url: str | None = None,
    ) -> CreateInvoiceResult:
        """Buat Xendit Hosted Checkout Invoice melalui ``POST /v2/invoices``."""
        if amount <= 0:
            raise ValueError("Amount must be greater than 0")

        clamped_duration = max(
            MIN_INVOICE_DURATION_SECONDS,
            min(int(duration_seconds), MAX_INVOICE_DURATION_SECONDS),
        )

        if not self.secret_key:
            self._guard_unconfigured("create-invoice")
            return _sandbox_create_invoice_result(order_id, amount, clamped_duration)

        frontend_base = settings.ppdb_frontend_url.rstrip("/")
        url = f"{self.base_url}/v2/invoices"
        payload: dict[str, Any] = {
            "external_id": order_id,
            "amount": int(amount),
            "description": description or "Biaya Formulir Pendaftaran PPDB PTDARRAHMAN",
            "invoice_duration": clamped_duration,
            "currency": "IDR",
            "success_redirect_url": success_redirect_url
            or f"{frontend_base}/checkout?payment=success",
            "failure_redirect_url": failure_redirect_url
            or f"{frontend_base}/checkout?payment=failed",
        }

        if customer_details:
            customer: dict[str, Any] = {}
            name = _as_str(
                customer_details.get("full_name") or customer_details.get("first_name")
            )
            email = _as_str(customer_details.get("email"))
            mobile = _format_id_mobile(_as_str(customer_details.get("phone")))
            if name:
                customer["given_names"] = name
            if email and "@" in email:
                customer["email"] = email
                payload["payer_email"] = email
            if mobile:
                customer["mobile_number"] = mobile
            if customer:
                payload["customer"] = customer

        try:
            with httpx.Client(timeout=15.0) as client:
                resp = client.post(url, headers=self._headers(), json=payload)
        except httpx.RequestError as exc:
            logger.error("Xendit create_invoice network error: %s", exc)
            raise XenditUncertainError(
                f"Koneksi ke gateway pembayaran gagal: {exc}"
            ) from exc

        if resp.status_code >= 500:
            logger.error(
                "Xendit create_invoice server error: %s - %s",
                resp.status_code,
                _safe_body(resp),
            )
            raise XenditUncertainError(
                f"Gateway pembayaran membalas error server ({resp.status_code})",
                status_code=resp.status_code,
                details=_safe_body(resp),
            )

        if resp.status_code >= 400:
            detail_msg = _extract_error_message(resp)
            logger.warning(
                "Xendit create_invoice rejected: %s - %s",
                resp.status_code,
                detail_msg,
            )
            raise XenditError(
                f"Gateway pembayaran menolak pembuatan tagihan ({resp.status_code}): {detail_msg}",
                status_code=resp.status_code,
                details=detail_msg,
            )

        try:
            raw = resp.json()
        except ValueError as exc:
            raise XenditUncertainError(
                "Body respons create-invoice bukan JSON yang valid",
                status_code=502,
                details=_safe_body(resp),
            ) from exc

        return normalize_create_invoice_response(raw)

    def get_invoice_status(self, invoice_id: str) -> InvoiceStatusResult:
        """Sinkronkan status invoice dari ``GET /v2/invoices/{invoice_id}``."""
        if not invoice_id:
            raise ValueError("invoice_id must not be empty")

        if not self.secret_key:
            self._guard_unconfigured("get-invoice-status")
            now = datetime.datetime.now(WIB)
            return normalize_invoice_status_response(
                {
                    "id": invoice_id
                    if invoice_id.startswith("xendit-")
                    else f"xendit-sandbox-{invoice_id}",
                    "external_id": invoice_id,
                    "status": "PENDING",
                    "created": now.isoformat(),
                    "is_sandbox": True,
                }
            )

        inv_url = f"{self.base_url}/v2/invoices/{invoice_id}"
        try:
            with httpx.Client(timeout=15.0) as client:
                resp = client.get(inv_url, headers=self._headers())
        except httpx.RequestError as exc:
            logger.error("Xendit get_invoice network error: %s", exc)
            raise XenditUncertainError(
                f"Koneksi ke gateway pembayaran gagal: {exc}"
            ) from exc

        if resp.status_code >= 500:
            raise XenditUncertainError(
                f"Gateway pembayaran membalas error server ({resp.status_code})",
                status_code=resp.status_code,
                details=_safe_body(resp),
            )

        if resp.status_code >= 400:
            detail_msg = _extract_error_message(resp)
            raise XenditError(
                f"Gagal memeriksa status tagihan ({resp.status_code}): {detail_msg}",
                status_code=resp.status_code,
                details=detail_msg,
            )

        try:
            raw = resp.json()
        except ValueError as exc:
            raise XenditUncertainError(
                "Body respons get-invoice bukan JSON yang valid",
                status_code=502,
                details=_safe_body(resp),
            ) from exc

        return normalize_invoice_status_response(raw)

    def expire_invoice(self, invoice_id: str) -> CancelInvoiceResult:
        """Kedaluwarsakan invoice Xendit secara eksplisit (mis. saat gelombang ditutup).

        Memastikan belum ada pembayaran PAID/SETTLED sebelum mengeksekusi ``POST /invoices/{id}/expire!``.
        """
        if not invoice_id:
            raise ValueError("invoice_id must not be empty")

        if not self.secret_key:
            self._guard_unconfigured("expire-invoice")
            return CancelInvoiceResult(
                confirmed=True,
                message="Success, mock expire",
                raw={"status": "EXPIRED", "is_sandbox": True},
            )

        if invoice_id.startswith(("xendit-sandbox-", "mock-", "midtrans-")):
            return CancelInvoiceResult(
                confirmed=True,
                message="Transaksi sandbox/lama dibatalkan",
                raw={"status": "EXPIRED"},
            )

        try:
            status_res = self.get_invoice_status(invoice_id)
        except XenditError as exc:
            if exc.status_code == 404:
                return CancelInvoiceResult(
                    confirmed=True,
                    message="Invoice tidak ditemukan di gateway; ditandai selesai lokal",
                    raw={"status": "NOT_FOUND"},
                )
            raise

        if status_res.status == STATUS_COMPLETED:
            return CancelInvoiceResult(
                confirmed=False,
                message="Pembayaran sudah selesai di gateway",
                raw=status_res.raw,
            )
        if status_res.status == STATUS_CANCELED:
            return CancelInvoiceResult(
                confirmed=True,
                message="Invoice sudah tidak aktif di gateway",
                raw=status_res.raw,
            )

        try:
            expire_url = f"{self.base_url}/invoices/{invoice_id}/expire!"
            with httpx.Client(timeout=10.0) as client:
                resp = client.post(expire_url, headers=self._headers())
            if resp.status_code >= 500:
                raise XenditUncertainError(
                    f"Gateway error saat expire invoice ({resp.status_code})",
                    status_code=resp.status_code,
                )
            raw_exp = resp.json() if resp.content else status_res.raw
        except XenditUncertainError:
            raise
        except Exception as exc:
            logger.warning("Expire Xendit invoice %s tidak pasti: %s", invoice_id, exc)
            raise XenditUncertainError(
                f"Pembatalan invoice belum dapat dipastikan: {exc}"
            ) from exc

        return CancelInvoiceResult(
            confirmed=True,
            message="Invoice ditutup di gateway",
            raw=raw_exp if isinstance(raw_exp, dict) else status_res.raw,
        )


_default_client: XenditClient | None = None


def get_xendit_client() -> XenditClient:
    global _default_client
    if _default_client is None:
        _default_client = XenditClient()
    return _default_client


def reset_xendit_client() -> None:
    global _default_client
    _default_client = None
