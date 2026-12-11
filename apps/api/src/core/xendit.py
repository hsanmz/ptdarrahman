"""apps/api/src/core/xendit.py

Xendit QR Codes API (v2 / 2022-07-31) client + centralized response normalization.

Official documentation reference:
- Create QR Code: https://developers.xendit.co/api-reference/#create-qr-code
- Get QR Code by ID: https://developers.xendit.co/api-reference/#get-qr-code-by-id
- Get Payments by QR ID: https://developers.xendit.co/api-reference/#get-payments-by-qr-id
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
import hashlib
import hmac
import logging
from dataclasses import dataclass, field
from typing import Any
from zoneinfo import ZoneInfo

import httpx

from src.core.config import settings

logger = logging.getLogger("ptdarrahman.xendit")
WIB = ZoneInfo("Asia/Jakarta")

XENDIT_API_BASE_URL = "https://api.xendit.co"
XENDIT_QR_API_VERSION = "2022-07-31"

# ── Canonical status provider ────────────────────────────────────────────────
STATUS_PENDING = "pending"
STATUS_COMPLETED = "completed"
STATUS_CANCELED = "canceled"
STATUS_UNKNOWN = "unknown"

_SUCCESS_STATUSES = {"succeeded", "completed", "paid", "settled", "success"}
_PENDING_STATUSES = {"active", "pending", "processing"}
_CANCELED_STATUSES = {
    "inactive",
    "expired",
    "failed",
    "voided",
    "cancel",
    "canceled",
    "cancelled",
}

_MAX_LOGGED_BODY = 500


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


# ── Dataclasses hasil normalisasi ───────────────────────────────────────────


@dataclass(frozen=True)
class CreateTransactionResult:
    txn_id: str
    order_id: str | None
    amount: int | None
    fee: int | None
    total_payment: int | None
    payment_method: str | None
    qr_string: str | None
    payment_link: str | None
    va_number: str | None
    expired_at: str | None
    is_sandbox: bool
    raw: dict[str, Any] = field(repr=False)


@dataclass(frozen=True)
class TransactionStatusResult:
    txn_id: str | None
    order_id: str | None
    amount: int | None
    status: str  # canonical: pending | completed | canceled | unknown
    provider_status: str  # nilai mentah dari provider (lowercase)
    completed_at: str | None
    is_sandbox: bool
    raw: dict[str, Any] = field(repr=False)


@dataclass(frozen=True)
class CancelTransactionResult:
    confirmed: bool
    message: str | None
    raw: dict[str, Any] = field(repr=False)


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
        import json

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


def normalize_create_response(raw: Any) -> CreateTransactionResult:
    """Normalisasi respons Create QR Code Xendit; wajib memuat ``id`` (txn_id)."""
    data = _unwrap_response(raw)

    txn_id = _as_str(data.get("id") or data.get("qr_id") or data.get("txn_id"))
    if not txn_id:
        raise XenditUncertainError(
            "Respons create-qr-code Xendit tidak memuat id",
            details=_safe_dump(raw),
        )

    qr_string = _as_str(data.get("qr_string"))
    payment_link = _as_str(data.get("invoice_url") or data.get("payment_link"))
    amount = _as_int(data.get("amount"))
    expired_at = _as_str(
        data.get("expiry_date") or data.get("expires_at") or data.get("expired_at")
    )

    return CreateTransactionResult(
        txn_id=txn_id,
        order_id=_as_str(data.get("reference_id") or data.get("external_id") or data.get("order_id")),
        amount=amount,
        fee=_as_int(data.get("fee")),
        total_payment=amount,
        payment_method="xendit_invoice" if (payment_link and not qr_string) else "qris",
        qr_string=qr_string,
        payment_link=payment_link,
        va_number=None,
        expired_at=expired_at,
        is_sandbox=bool(data.get("is_sandbox", not settings.xendit_is_production)),
        raw=data,
    )


def normalize_status_response(raw: Any) -> TransactionStatusResult:
    """Normalisasi respons status QR Code / QR Payment Xendit; wajib memuat ``status``."""
    data = _unwrap_response(raw)
    provider_status = _as_str(data.get("status") or data.get("payment_status"))
    if not provider_status:
        raise XenditUncertainError(
            "Respons status transaksi Xendit tidak memuat field status",
            details=_safe_dump(raw),
        )
    # Pada objek qr.payment, qr_id adalah ID QR Code dan id adalah ID pembayaran (qrpy_...)
    qr_id = _as_str(data.get("qr_id") or data.get("id") or data.get("txn_id"))
    return TransactionStatusResult(
        txn_id=qr_id,
        order_id=_as_str(data.get("reference_id") or data.get("external_id") or data.get("order_id")),
        amount=_as_int(data.get("amount")),
        status=canonical_status(provider_status),
        provider_status=provider_status.lower(),
        completed_at=_as_str(
            data.get("paid_at")
            or data.get("created")
            or data.get("updated")
            or data.get("completed_at")
        ),
        is_sandbox=bool(data.get("is_sandbox", not settings.xendit_is_production)),
        raw=data,
    )


# ── Sandbox Deterministic Generator ──────────────────────────────────────────


def _sandbox_create_result(
    order_id: str, amount: int, method: str = "qris"
) -> CreateTransactionResult:
    """Mock respons QRIS Xendit deterministik untuk local dev / CI tanpa API key."""
    now = datetime.datetime.now(WIB)
    expired_at = now + datetime.timedelta(minutes=15)
    txn_id = f"xendit-sandbox-{order_id}"

    qr_raw = (
        f"00020101021226590016ID.CO.XENDIT.WWW0118936000020110000000"
        f"0215{order_id:0<15}51440014ID.CO.QRIS.WWW0215{order_id:0<15}"
        f"520458125303360540{len(str(amount)):02d}{amount}5802ID5911PTDARRAHMAN"
        f"6006BOGOR61051661062070703A016304"
    )
    crc = hashlib.md5(f"{order_id}-{amount}".encode()).hexdigest()[:4].upper()
    qr_string = f"{qr_raw}{crc}"

    data = {
        "id": txn_id,
        "reference_id": order_id,
        "type": "DYNAMIC",
        "currency": "IDR",
        "amount": amount,
        "status": "ACTIVE",
        "qr_string": qr_string,
        "created": now.isoformat(),
        "updated": now.isoformat(),
        "expires_at": expired_at.isoformat(),
        "is_sandbox": True,
    }
    return normalize_create_response(data)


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
            "api-version": XENDIT_QR_API_VERSION,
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

    def create_transaction(
        self,
        order_id: str,
        amount: int,
        method: str = "qris",
        item_name: str = "Biaya Formulir PPDB",
        customer_details: dict[str, Any] | None = None,
        expires_in_minutes: int = 15,
    ) -> CreateTransactionResult:
        """Buat Dynamic QR Code (QRIS) melalui Xendit QR Codes API (POST /qr_codes)."""
        if amount <= 0:
            raise ValueError("Amount must be greater than 0")

        if not self.secret_key:
            self._guard_unconfigured("create-transaction")
            return _sandbox_create_result(order_id, amount, method)

        url = f"{self.base_url}/v2/invoices"
        duration_seconds = max(900, int(expires_in_minutes) * 60)
        payload: dict[str, Any] = {
            "external_id": order_id,
            "amount": int(amount),
            "description": item_name or "Biaya Formulir PPDB PTDARRAHMAN",
            "invoice_duration": duration_seconds,
            "currency": "IDR",
            "success_redirect_url": f"{settings.ppdb_frontend_url.rstrip('/')}/checkout?payment=success",
            "failure_redirect_url": f"{settings.ppdb_frontend_url.rstrip('/')}/checkout?payment=failed",
        }
        if customer_details:
            customer: dict[str, Any] = {}
            name = _as_str(
                customer_details.get("first_name") or customer_details.get("full_name")
            )
            phone = _as_str(customer_details.get("phone"))
            email = _as_str(customer_details.get("email"))
            if name:
                customer["given_names"] = name
            if phone:
                digits = "".join(ch for ch in phone if ch.isdigit())
                if digits.startswith("0"):
                    digits = "62" + digits[1:]
                if digits.startswith("62") and 9 <= len(digits) <= 15:
                    customer["mobile_number"] = f"+{digits}"
            if email:
                customer["email"] = email
            if customer:
                payload["customer"] = customer

        headers = {k: v for k, v in self._headers().items() if k != "api-version"}

        try:
            with httpx.Client(timeout=15.0) as client:
                resp = client.post(url, headers=headers, json=payload)
        except httpx.RequestError as exc:
            logger.error("Xendit create_transaction network error: %s", exc)
            raise XenditUncertainError(
                f"Koneksi ke gateway Xendit gagal: {exc}"
            ) from exc

        if resp.status_code >= 500:
            logger.error(
                "Xendit create_transaction server error: %s - %s",
                resp.status_code,
                _safe_body(resp),
            )
            raise XenditUncertainError(
                f"Gateway Xendit membalas error server ({resp.status_code})",
                status_code=resp.status_code,
                details=_safe_body(resp),
            )

        if resp.status_code >= 400:
            logger.warning(
                "Xendit create_transaction rejected: %s - %s",
                resp.status_code,
                _safe_body(resp),
            )
            raise XenditError(
                f"Xendit menolak pembuatan transaksi ({resp.status_code})",
                status_code=resp.status_code,
                details=_safe_body(resp),
            )

        try:
            raw = resp.json()
        except ValueError as exc:
            raise XenditUncertainError(
                "Body respons create-qr-code bukan JSON yang valid",
                status_code=502,
                details=_safe_body(resp),
            ) from exc

        return normalize_create_response(raw)

    def get_transaction_status(self, qr_id: str) -> TransactionStatusResult:
        """Sinkronkan status transaksi Xendit (Invoices v2 atau QR Codes legacy)."""
        if not qr_id:
            raise ValueError("qr_id must not be empty")

        if not self.secret_key:
            self._guard_unconfigured("get-transaction-status")
            now = datetime.datetime.now(WIB)
            return normalize_status_response(
                {
                    "id": qr_id if qr_id.startswith("xendit-") else f"xendit-sandbox-{qr_id}",
                    "reference_id": qr_id,
                    "status": "ACTIVE",
                    "created": now.isoformat(),
                    "is_sandbox": True,
                }
            )

        if not qr_id.startswith("qr_"):
            inv_url = f"{self.base_url}/v2/invoices/{qr_id}"
            headers = {k: v for k, v in self._headers().items() if k != "api-version"}
            try:
                with httpx.Client(timeout=15.0) as client:
                    inv_resp = client.get(inv_url, headers=headers)
            except httpx.RequestError as exc:
                logger.error("Xendit get_invoice network error: %s", exc)
                raise XenditUncertainError(
                    f"Koneksi ke gateway Xendit gagal: {exc}"
                ) from exc

            if inv_resp.status_code >= 500:
                raise XenditUncertainError(
                    f"Gateway Xendit membalas error server ({inv_resp.status_code})",
                    status_code=inv_resp.status_code,
                    details=_safe_body(inv_resp),
                )

            if inv_resp.status_code >= 400:
                raise XenditError(
                    f"Xendit menolak pengecekan status ({inv_resp.status_code})",
                    status_code=inv_resp.status_code,
                    details=_safe_body(inv_resp),
                )

            try:
                raw_inv = inv_resp.json()
            except ValueError as exc:
                raise XenditUncertainError(
                    "Body respons get-invoice bukan JSON yang valid",
                    status_code=502,
                    details=_safe_body(inv_resp),
                ) from exc

            return normalize_status_response(raw_inv)

        # Legacy QR Codes API (qr_*)

        # 1. Periksa apakah sudah ada pembayaran SUCCEEDED pada QR code ini
        payments_url = f"{self.base_url}/qr_codes/{qr_id}/payments"
        try:
            with httpx.Client(timeout=15.0) as client:
                pay_resp = client.get(payments_url, headers=self._headers())
        except httpx.RequestError as exc:
            logger.error("Xendit get_qr_payments network error: %s", exc)
            raise XenditUncertainError(
                f"Koneksi ke gateway Xendit gagal: {exc}"
            ) from exc

        if pay_resp.status_code >= 500:
            raise XenditUncertainError(
                f"Gateway Xendit membalas error server ({pay_resp.status_code})",
                status_code=pay_resp.status_code,
                details=_safe_body(pay_resp),
            )

        if pay_resp.status_code == 200:
            try:
                pay_raw = pay_resp.json()
                payments = pay_raw.get("data") if isinstance(pay_raw, dict) else None
                if isinstance(payments, list):
                    for p in payments:
                        if isinstance(p, dict) and canonical_status(p.get("status")) == STATUS_COMPLETED:
                            return normalize_status_response(p)
            except ValueError as exc:
                raise XenditUncertainError(
                    "Body respons qr_codes/payments bukan JSON yang valid",
                    status_code=502,
                    details=_safe_body(pay_resp),
                ) from exc

        # 2. Belum ada pembayaran sukses → periksa status objek QR Code (ACTIVE / INACTIVE)
        qr_url = f"{self.base_url}/qr_codes/{qr_id}"
        try:
            with httpx.Client(timeout=15.0) as client:
                resp = client.get(qr_url, headers=self._headers())
        except httpx.RequestError as exc:
            logger.error("Xendit get_qr_code network error: %s", exc)
            raise XenditUncertainError(
                f"Koneksi ke gateway Xendit gagal: {exc}"
            ) from exc

        if resp.status_code >= 500:
            logger.error(
                "Xendit get_qr_code server error: %s - %s",
                resp.status_code,
                _safe_body(resp),
            )
            raise XenditUncertainError(
                f"Gateway Xendit membalas error server ({resp.status_code})",
                status_code=resp.status_code,
                details=_safe_body(resp),
            )

        if resp.status_code >= 400:
            logger.warning(
                "Xendit get_qr_code rejected: %s - %s",
                resp.status_code,
                _safe_body(resp),
            )
            raise XenditError(
                f"Xendit menolak pengecekan status ({resp.status_code})",
                status_code=resp.status_code,
                details=_safe_body(resp),
            )

        try:
            raw = resp.json()
        except ValueError as exc:
            raise XenditUncertainError(
                "Body respons get-qr-code bukan JSON yang valid",
                status_code=502,
                details=_safe_body(resp),
            ) from exc

        return normalize_status_response(raw)

    def cancel_transaction(self, qr_id: str) -> CancelTransactionResult:
        """Verifikasi bahwa QR Code belum dibayar sebelum membatalkan transaksi lokal.

        Pada Xendit QR Codes API (2022-07-31), Dynamic QR akan kedaluwarsa otomatis
        saat melewati ``expires_at``. Sebelum menutup transaksi di lokal, kita wajib
        memastikan belum ada pembayaran SUCCEEDED di sisi Xendit.
        """
        if not qr_id:
            raise ValueError("qr_id must not be empty")

        if not self.secret_key:
            self._guard_unconfigured("cancel-transaction")
            return CancelTransactionResult(
                confirmed=True,
                message="Success, mock cancel",
                raw={"status": "INACTIVE", "is_sandbox": True},
            )

        if qr_id.startswith(("xendit-sandbox-", "mock-", "midtrans-")):
            return CancelTransactionResult(
                confirmed=True,
                message="Transaksi sandbox/lama dibatalkan",
                raw={"status": "CANCELLED"},
            )

        try:
            status_res = self.get_transaction_status(qr_id)
        except XenditError as exc:
            if exc.status_code == 404:
                return CancelTransactionResult(
                    confirmed=True,
                    message="Transaksi tidak ditemukan di Xendit; dibatalkan di lokal",
                    raw={"status": "NOT_FOUND"},
                )
            raise
        if status_res.status == STATUS_COMPLETED:
            return CancelTransactionResult(
                confirmed=False,
                message="Pembayaran sudah selesai di Xendit",
                raw=status_res.raw,
            )

        if not qr_id.startswith(("qr_", "xendit-")):
            try:
                expire_url = f"{self.base_url}/invoices/{qr_id}/expire!"
                headers = {k: v for k, v in self._headers().items() if k != "api-version"}
                with httpx.Client(timeout=10.0) as client:
                    client.post(expire_url, headers=headers)
            except Exception as exc:
                logger.debug("Best-effort expire Xendit invoice %s: %s", qr_id, exc)

        return CancelTransactionResult(
            confirmed=True,
            message="Transaksi dibatalkan di Xendit",
            raw=status_res.raw,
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
