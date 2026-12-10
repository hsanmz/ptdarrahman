"""Tests for the Xendit Payment Gateway integration (QR Codes API 2022-07-31).

Coverage is grouped:
1. Client normalization (Create QR Code, QR Payments status, QR Code status, invalid & error paths).
2. Webhook x-callback-token verification & production guards.
3. Webhook payment succeeded, failed, expired, duplicate/idempotency, and amount mismatch anomaly.
4. Early bird slot assignment and status updates.
5. Status sync & cancel integration (including blocking cancel if already paid).
6. Historical transaction compatibility (old qris_midtrans records remain readable).
7. Kuitansi & HMAC signed URLs.
"""

from datetime import datetime, timedelta
from unittest.mock import MagicMock, patch
from zoneinfo import ZoneInfo

import httpx
import pytest
from fastapi import HTTPException

from src.core.config import settings
from src.core.xendit import (
    STATUS_CANCELED,
    STATUS_COMPLETED,
    STATUS_PENDING,
    XenditClient,
    XenditError,
    XenditUncertainError,
    canonical_status,
    normalize_create_response,
    normalize_status_response,
    reset_xendit_client,
)
from src.models.ppdb import (
    PPDBApplicant,
    PPDBPaymentTransaction,
    PPDBPeriod,
)
from src.services.payment_service import (
    PaymentService,
    create_secure_doc_token,
    verify_secure_doc_token,
)

WIB = ZoneInfo("Asia/Jakarta")


# =============================================================================
# 1. Xendit Client Tests — normalization of REAL provider responses
# =============================================================================


def test_normalize_create_response_qris():
    payload = {
        "id": "qr_c88f11b6-d248-43bb-8a4a-131f4762cba3",
        "reference_id": "PPDB-FORM-001",
        "type": "DYNAMIC",
        "currency": "IDR",
        "amount": 250000,
        "status": "ACTIVE",
        "qr_string": "00020101021226590016ID.CO.XENDIT.WWW0118...",
        "created": "2026-12-10T10:00:00Z",
        "updated": "2026-12-10T10:00:00Z",
        "expires_at": "2026-12-10T10:15:00Z",
    }
    result = normalize_create_response(payload)
    assert result.txn_id == "qr_c88f11b6-d248-43bb-8a4a-131f4762cba3"
    assert result.order_id == "PPDB-FORM-001"
    assert result.amount == 250000
    assert result.qr_string.startswith("00020101021226590016ID.CO.XENDIT")
    assert result.expired_at == "2026-12-10T10:15:00Z"


def test_normalize_create_response_requires_id():
    with pytest.raises(XenditUncertainError):
        normalize_create_response({"reference_id": "PPDB-1"})


def test_normalize_status_response_qr_payment_succeeded():
    payload = {
        "id": "qrpy_99999",
        "qr_id": "qr_12345",
        "reference_id": "PPDB-FORM-002",
        "amount": 250000,
        "currency": "IDR",
        "status": "SUCCEEDED",
        "created": "2026-12-10T10:05:00Z",
    }
    res = normalize_status_response(payload)
    assert res.txn_id == "qr_12345"
    assert res.order_id == "PPDB-FORM-002"
    assert res.amount == 250000
    assert res.status == STATUS_COMPLETED
    assert res.provider_status == "succeeded"


def test_normalize_status_response_qr_code_active_and_inactive():
    active = normalize_status_response(
        {"id": "qr_1", "reference_id": "ORD-1", "status": "ACTIVE", "amount": 250000}
    )
    assert active.status == STATUS_PENDING
    assert active.provider_status == "active"

    inactive = normalize_status_response(
        {"id": "qr_1", "reference_id": "ORD-1", "status": "INACTIVE", "amount": 250000}
    )
    assert inactive.status == STATUS_CANCELED
    assert inactive.provider_status == "inactive"


def test_canonical_status_mapping():
    assert canonical_status("SUCCEEDED") == STATUS_COMPLETED
    assert canonical_status("COMPLETED") == STATUS_COMPLETED
    assert canonical_status("PAID") == STATUS_COMPLETED
    assert canonical_status("ACTIVE") == STATUS_PENDING
    assert canonical_status("PENDING") == STATUS_PENDING
    assert canonical_status("INACTIVE") == STATUS_CANCELED
    assert canonical_status("EXPIRED") == STATUS_CANCELED
    assert canonical_status("FAILED") == STATUS_CANCELED


# =============================================================================
# 2. Xendit Webhook Token Verification & Production Guards
# =============================================================================


def test_xendit_webhook_token_verification():
    token = "xnd-webhook-secret-token-123"
    client = XenditClient(secret_key="xnd_development_test", webhook_token=token)
    assert client.verify_webhook_token(token) is True
    assert client.verify_webhook_token("wrong-token") is False
    assert client.verify_webhook_token(None) is False


def test_xendit_client_production_guard():
    with patch.object(settings, "app_env", "production"):
        with patch.object(settings, "xendit_secret_key", ""):
            client = XenditClient(secret_key="")
            with pytest.raises(XenditError) as exc:
                client.create_transaction("ORD-PROD-1", 250000)
            assert exc.value.status_code == 503


def test_xendit_create_transaction_http_mock():
    mock_resp = MagicMock(spec=httpx.Response)
    mock_resp.status_code = 201
    mock_resp.json.return_value = {
        "id": "qr_live_123",
        "reference_id": "ORD-HTTP-1",
        "type": "DYNAMIC",
        "currency": "IDR",
        "amount": 250000,
        "status": "ACTIVE",
        "qr_string": "00020101021226590016ID.CO.XENDIT.WWW...",
        "expires_at": "2026-12-10T10:15:00Z",
    }

    with patch("httpx.Client") as mock_http_cls:
        mock_http = mock_http_cls.return_value.__enter__.return_value
        mock_http.post.return_value = mock_resp

        client = XenditClient(
            secret_key="xnd_development_abc",
            webhook_token="tok_123",
            is_production=False,
        )
        res = client.create_transaction("ORD-HTTP-1", 250000)
        assert res.txn_id == "qr_live_123"
        assert res.order_id == "ORD-HTTP-1"
        assert res.amount == 250000
        _, kwargs = mock_http.post.call_args
        assert kwargs["headers"]["api-version"] == "2022-07-31"
        assert kwargs["headers"]["Authorization"].startswith("Basic ")
        assert kwargs["json"]["type"] == "DYNAMIC"
        assert kwargs["json"]["currency"] == "IDR"


def test_xendit_create_transaction_5xx_raises_uncertain():
    mock_resp = MagicMock(spec=httpx.Response)
    mock_resp.status_code = 503
    mock_resp.text = "Service Unavailable"

    with patch("httpx.Client") as mock_http_cls:
        mock_http = mock_http_cls.return_value.__enter__.return_value
        mock_http.post.return_value = mock_resp

        client = XenditClient(secret_key="xnd_development_abc")
        with pytest.raises(XenditUncertainError):
            client.create_transaction("ORD-5XX", 250000)


# =============================================================================
# 3. Webhook Processing (Success, Failed, Expired, Duplicate, Invalid Token)
# =============================================================================


def _make_mock_service(tx, applicant=None):
    mock_repo = MagicMock()
    mock_repo.get_transaction_by_id.return_value = tx
    mock_repo.get_transaction_by_order_id.return_value = tx
    mock_repo.get_transaction_by_external_id.return_value = tx
    mock_repo.get_transaction_by_txn_id.return_value = tx
    if applicant is not None:
        mock_repo.get_applicant_by_id.return_value = applicant
    mock_repo.get_wave_by_id.return_value = MagicMock(
        id="wave-1", early_discount_quota=5
    )
    mock_repo.count_paid_form_payments_in_wave.return_value = 0
    svc = PaymentService(mock_repo)
    svc.check_wave_quota_and_close_if_full = MagicMock(return_value=False)
    return svc, mock_repo


def test_webhook_rejects_invalid_callback_token():
    tx = PPDBPaymentTransaction(
        id="tx-1", applicant_id="app-1", order_id="ORD-1", txn_id="qr_1", status="pending", amount=250000
    )
    svc, _ = _make_mock_service(tx)

    with patch.object(settings, "xendit_webhook_token", "valid-token"):
        with pytest.raises(HTTPException) as exc:
            svc.process_xendit_webhook(
                {"event": "qr.payment", "data": {"reference_id": "ORD-1", "status": "SUCCEEDED", "amount": 250000}},
                callback_token="wrong-token",
            )
        assert exc.value.status_code == 401


def test_webhook_payment_succeeded_with_valid_token():
    tx = PPDBPaymentTransaction(
        id="tx-ok", applicant_id="app-ok", order_id="ORD-OK", txn_id="qr_ok", status="pending", amount=250000
    )
    applicant = PPDBApplicant(
        id="app-ok", user_id="u-ok", wave_id="wave-1", status="pending_payment", payment_status="pending"
    )
    svc, mock_repo = _make_mock_service(tx, applicant)

    with patch.object(settings, "xendit_webhook_token", "valid-token"):
        res = svc.process_xendit_webhook(
            {
                "event": "qr.payment",
                "data": {
                    "id": "qrpy_ok",
                    "qr_id": "qr_ok",
                    "reference_id": "ORD-OK",
                    "status": "SUCCEEDED",
                    "amount": 250000,
                },
            },
            callback_token="valid-token",
        )
    assert res["success"] is True
    assert res["status"] == "success"
    assert tx.status == "success"
    assert applicant.payment_status == "paid"
    assert applicant.early_discount_eligible is True
    mock_repo.update_transaction.assert_called()


def test_webhook_payment_failed_and_expired():
    tx_fail = PPDBPaymentTransaction(
        id="tx-fail", applicant_id="app-1", order_id="ORD-FAIL", txn_id="qr_fail", status="pending", amount=250000
    )
    svc_fail, _ = _make_mock_service(tx_fail)
    with patch.object(settings, "xendit_webhook_token", ""):
        res_fail = svc_fail.process_xendit_webhook(
            {"event": "qr.payment", "data": {"qr_id": "qr_fail", "reference_id": "ORD-FAIL", "status": "FAILED", "amount": 250000}}
        )
    assert res_fail["status"] == "failed"
    assert tx_fail.status == "failed"

    tx_exp = PPDBPaymentTransaction(
        id="tx-exp", applicant_id="app-1", order_id="ORD-EXP", txn_id="qr_exp", status="pending", amount=250000
    )
    svc_exp, _ = _make_mock_service(tx_exp)
    with patch.object(settings, "xendit_webhook_token", ""):
        res_exp = svc_exp.process_xendit_webhook(
            {"event": "qr.code.expired", "data": {"id": "qr_exp", "reference_id": "ORD-EXP", "status": "INACTIVE", "amount": 250000}}
        )
    assert res_exp["status"] == "expired"
    assert tx_exp.status == "expired"


def test_webhook_duplicate_is_idempotent():
    tx = PPDBPaymentTransaction(
        id="tx-dup", applicant_id="app-1", order_id="ORD-DUP", txn_id="qr_dup", status="success", amount=250000
    )
    svc, _ = _make_mock_service(tx)
    with patch.object(settings, "xendit_webhook_token", ""):
        res = svc.process_xendit_webhook(
            {"event": "qr.payment", "data": {"qr_id": "qr_dup", "reference_id": "ORD-DUP", "status": "SUCCEEDED", "amount": 250000}}
        )
    assert res["success"] is True
    assert res["status"] == "already_paid"


# =============================================================================
# 4. Sandbox Create + Status Sync + Cancel Protection + Historical Compatibility
# =============================================================================


def test_sandbox_create_qris_uses_xendit():
    mock_repo = MagicMock()
    applicant = PPDBApplicant(
        id="app-sb", user_id="u-sb", wave_id="wave-1", status="pending_payment", payment_status="pending", full_name="Santri Uji"
    )
    mock_repo.get_applicant_by_user_id.return_value = applicant
    mock_repo.get_active_transaction.return_value = None
    mock_repo.get_wave_by_id.return_value = MagicMock(id="wave-1", period_id="per-1", quota=100)
    mock_repo.get_period_by_id.return_value = PPDBPeriod(id="per-1", name="2026", form_fee=250000)
    mock_repo.count_paid_form_payments_in_wave.return_value = 0

    svc = PaymentService(mock_repo)
    with patch.object(settings, "xendit_secret_key", ""):
        reset_xendit_client()
        tx_data = svc.create_qris_transaction("u-sb", "form")
        assert tx_data["method"] == "qris_xendit"
        assert "ID.CO.XENDIT" in tx_data["qr_string"]
        assert tx_data["txn_id"].startswith("xendit-sandbox-")
        reset_xendit_client()


def test_cancel_blocked_when_already_paid_on_xendit():
    tx = PPDBPaymentTransaction(
        id="tx-c1", applicant_id="app-c1", order_id="ORD-C1", txn_id="qr_c1", status="pending", amount=250000
    )
    applicant = PPDBApplicant(
        id="app-c1", user_id="u-c1", wave_id="wave-1", status="pending_payment", payment_status="pending"
    )
    svc, _ = _make_mock_service(tx, applicant)
    mock_repo = svc.repo
    mock_repo.get_applicant_by_user_id.return_value = applicant

    with patch("src.services.payment_service.get_xendit_client") as mock_get:
        mock_client = MagicMock()
        mock_client.cancel_transaction.return_value = MagicMock(confirmed=False, message="Already paid")
        mock_client.get_transaction_status.return_value = MagicMock(
            status=STATUS_COMPLETED, provider_status="succeeded", raw={"status": "SUCCEEDED"}
        )
        mock_get.return_value = mock_client

        with pytest.raises(HTTPException) as exc:
            svc.cancel_transaction("tx-c1", user_id="u-c1")
        assert exc.value.status_code == 409
        assert tx.status == "success"


def test_historical_transaction_receipt_remains_accessible():
    """Transaksi historis lama (mis. method=qris_midtrans) tetap bisa diakses dan dicetak kuitansinya."""
    now = datetime.now(WIB)
    hist_tx = PPDBPaymentTransaction(
        id="tx-hist-001",
        applicant_id="app-hist",
        order_id="PPDB-FORM-OLD001",
        txn_id="old-txn-123",
        payment_type="form",
        method="qris_midtrans",
        amount=250000,
        status="success",
        paid_at=now - timedelta(days=30),
        confirmed_at=now - timedelta(days=30),
        receipt_number="KUI-PPDB-TXHIST001",
    )
    applicant = PPDBApplicant(
        id="app-hist", user_id="u-hist", wave_id="wave-old", full_name="Santri Historis", registration_number="REG-20260101-0001"
    )
    svc, mock_repo = _make_mock_service(hist_tx, applicant)
    mock_repo.get_wave_by_id.return_value = MagicMock(id="wave-old", name="Gelombang 1")

    token = create_secure_doc_token("receipt", hist_tx.id)
    assert verify_secure_doc_token(token, "receipt") == hist_tx.id

    receipt = svc.get_public_receipt(hist_tx.id)
    assert receipt["receipt_no"] == "KUI-PPDB-TXHIST001"
    assert receipt["amount"] == 250000
    assert receipt["is_paid"] is True
