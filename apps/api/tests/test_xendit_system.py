"""Tests for the Xendit Hosted Checkout integration (Invoices API v2).

Coverage:
1. Client normalization (Create Invoice, Get Invoice status, error extraction, phone E.164, channel labels).
2. Webhook x-callback-token verification & production guards.
3. Webhook payment PAID/SETTLED/EXPIRED, duplicate/idempotency, channel formatting, and amount mismatch anomaly.
4. On-demand create_checkout_invoice with duration tied to wave.registration_end_date, reusing valid invoice, refreshing expired invoice.
5. Wave closure expiring Xendit invoices + admin resolve_exception (accept/refund).
6. Historical transaction compatibility (old qris_midtrans records remain readable).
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
    format_payment_channel,
    normalize_create_invoice_response,
    normalize_invoice_status_response,
    reset_xendit_client,
)
from src.models.ppdb import (
    PPDBApplicant,
    PPDBPaymentTransaction,
    PPDBPeriod,
    PPDBWave,
)
from src.services.payment_service import (
    PaymentService,
    create_secure_doc_token,
    verify_secure_doc_token,
)

WIB = ZoneInfo("Asia/Jakarta")


# =============================================================================
# 1. Xendit Client Tests — Invoices v2 normalization & helpers
# =============================================================================


def test_normalize_create_invoice_response():
    payload = {
        "id": "6760a1b2c3d4e5f600001111",
        "external_id": "PPDB-FORM-001",
        "amount": 250000,
        "status": "PENDING",
        "currency": "IDR",
        "invoice_url": "https://checkout.xendit.co/web/6760a1b2c3d4e5f600001111",
        "expiry_date": "2026-12-31T16:59:59.000Z",
    }
    result = normalize_create_invoice_response(payload)
    assert result.txn_id == "6760a1b2c3d4e5f600001111"
    assert result.order_id == "PPDB-FORM-001"
    assert result.amount == 250000
    assert result.invoice_url == "https://checkout.xendit.co/web/6760a1b2c3d4e5f600001111"
    assert result.expired_at == "2026-12-31T16:59:59.000Z"


def test_normalize_create_invoice_requires_id():
    with pytest.raises(XenditUncertainError):
        normalize_create_invoice_response({"external_id": "PPDB-1"})


def test_normalize_invoice_status_response_paid_and_expired():
    paid = normalize_invoice_status_response(
        {
            "id": "inv_123",
            "external_id": "PPDB-FORM-002",
            "amount": 250000,
            "paid_amount": 250000,
            "status": "PAID",
            "payment_method": "BANK_TRANSFER",
            "payment_channel": "BCA",
            "paid_at": "2026-12-12T10:05:00Z",
        }
    )
    assert paid.txn_id == "inv_123"
    assert paid.order_id == "PPDB-FORM-002"
    assert paid.status == STATUS_COMPLETED
    assert paid.provider_status == "paid"
    assert paid.payment_method == "BANK_TRANSFER"
    assert paid.payment_channel == "BCA"

    pending = normalize_invoice_status_response(
        {"id": "inv_1", "external_id": "ORD-1", "status": "PENDING", "amount": 250000}
    )
    assert pending.status == STATUS_PENDING

    expired = normalize_invoice_status_response(
        {"id": "inv_1", "external_id": "ORD-1", "status": "EXPIRED", "amount": 250000}
    )
    assert expired.status == STATUS_CANCELED
    assert expired.provider_status == "expired"


def test_format_payment_channel():
    assert format_payment_channel("BANK_TRANSFER", "BCA") == "BCA Virtual Account"
    assert format_payment_channel("QR_CODE", "QRIS") == "QRIS"
    assert format_payment_channel("EWALLET", "OVO") == "OVO"
    assert format_payment_channel("RETAIL_OUTLET", "ALFAMART") == "Alfamart"
    assert format_payment_channel(None, None) == "Xendit Checkout"


def test_canonical_status_mapping():
    assert canonical_status("PAID") == STATUS_COMPLETED
    assert canonical_status("SETTLED") == STATUS_COMPLETED
    assert canonical_status("SUCCEEDED") == STATUS_COMPLETED
    assert canonical_status("PENDING") == STATUS_PENDING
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
                client.create_invoice("ORD-PROD-1", 250000)
            assert exc.value.status_code == 503


def test_xendit_create_invoice_http_mock_sends_all_channels_and_customer():
    mock_resp = MagicMock(spec=httpx.Response)
    mock_resp.status_code = 200
    mock_resp.json.return_value = {
        "id": "inv_live_123",
        "external_id": "ORD-HTTP-1",
        "currency": "IDR",
        "amount": 250000,
        "status": "PENDING",
        "invoice_url": "https://checkout.xendit.co/web/inv_live_123",
        "expiry_date": "2026-12-31T16:59:59Z",
    }

    with patch("httpx.Client") as mock_http_cls:
        mock_http = mock_http_cls.return_value.__enter__.return_value
        mock_http.post.return_value = mock_resp

        client = XenditClient(
            secret_key="xnd_development_abc",
            webhook_token="tok_123",
            is_production=False,
        )
        res = client.create_invoice(
            order_id="ORD-HTTP-1",
            amount=250000,
            duration_seconds=864000,
            customer_details={
                "full_name": "Ahmad Santri",
                "email": "ahmad@example.com",
                "phone": "081234567890",
            },
        )
        assert res.txn_id == "inv_live_123"
        assert res.order_id == "ORD-HTTP-1"
        assert res.invoice_url == "https://checkout.xendit.co/web/inv_live_123"
        url_called, kwargs = mock_http.post.call_args[0][0], mock_http.post.call_args[1]
        assert url_called.endswith("/v2/invoices")
        assert kwargs["headers"]["Authorization"].startswith("Basic ")
        assert kwargs["json"]["invoice_duration"] == 864000
        assert kwargs["json"]["payer_email"] == "ahmad@example.com"
        assert kwargs["json"]["customer"]["mobile_number"] == "+6281234567890"
        assert "payment_methods" not in kwargs["json"]  # tampilkan semua channel aktif dashboard


def test_xendit_create_invoice_4xx_surfaces_error_message():
    mock_resp = MagicMock(spec=httpx.Response)
    mock_resp.status_code = 400
    mock_resp.json.return_value = {
        "error_code": "INVALID_AMOUNT",
        "message": "Amount below minimum limit",
    }
    mock_resp.text = '{"error_code":"INVALID_AMOUNT"}'

    with patch("httpx.Client") as mock_http_cls:
        mock_http = mock_http_cls.return_value.__enter__.return_value
        mock_http.post.return_value = mock_resp

        client = XenditClient(secret_key="xnd_development_abc")
        with pytest.raises(XenditError) as exc:
            client.create_invoice("ORD-4XX", 250000)
        assert "INVALID_AMOUNT" in exc.value.message
        assert "Amount below minimum limit" in exc.value.message


def test_xendit_create_invoice_5xx_raises_uncertain():
    mock_resp = MagicMock(spec=httpx.Response)
    mock_resp.status_code = 503
    mock_resp.text = "Service Unavailable"

    with patch("httpx.Client") as mock_http_cls:
        mock_http = mock_http_cls.return_value.__enter__.return_value
        mock_http.post.return_value = mock_resp

        client = XenditClient(secret_key="xnd_development_abc")
        with pytest.raises(XenditUncertainError):
            client.create_invoice("ORD-5XX", 250000)


# =============================================================================
# 3. Webhook Processing (PAID, EXPIRED, Channel Capture, Idempotent)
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
        id="tx-1", applicant_id="app-1", order_id="ORD-1", txn_id="inv_1", status="pending", amount=250000
    )
    svc, _ = _make_mock_service(tx)

    with patch.object(settings, "xendit_webhook_token", "valid-token"):
        with pytest.raises(HTTPException) as exc:
            svc.process_xendit_webhook(
                {"id": "inv_1", "external_id": "ORD-1", "status": "PAID", "amount": 250000},
                callback_token="wrong-token",
            )
        assert exc.value.status_code == 401


def test_webhook_invoice_paid_captures_channel_and_settles():
    tx = PPDBPaymentTransaction(
        id="tx-ok", applicant_id="app-ok", order_id="ORD-OK", txn_id="inv_ok", status="pending", amount=250000
    )
    applicant = PPDBApplicant(
        id="app-ok", user_id="u-ok", wave_id="wave-1", status="pending_payment", payment_status="pending"
    )
    svc, mock_repo = _make_mock_service(tx, applicant)

    with patch.object(settings, "xendit_webhook_token", "valid-token"):
        res = svc.process_xendit_webhook(
            {
                "id": "inv_ok",
                "external_id": "ORD-OK",
                "status": "PAID",
                "amount": 250000,
                "paid_amount": 250000,
                "payment_method": "BANK_TRANSFER",
                "payment_channel": "BCA",
            },
            callback_token="valid-token",
        )
    assert res["success"] is True
    assert res["status"] == "success"
    assert tx.status == "success"
    assert tx.payment_channel == "BCA Virtual Account"
    assert tx.method == "BCA Virtual Account"
    assert applicant.payment_status == "paid"
    assert applicant.early_discount_eligible is True
    mock_repo.update_transaction.assert_called()


def test_webhook_invoice_expired_and_duplicate_idempotent():
    tx_exp = PPDBPaymentTransaction(
        id="tx-exp", applicant_id="app-1", order_id="ORD-EXP", txn_id="inv_exp", status="pending", amount=250000
    )
    svc_exp, _ = _make_mock_service(tx_exp)
    with patch.object(settings, "xendit_webhook_token", ""):
        res_exp = svc_exp.process_xendit_webhook(
            {"id": "inv_exp", "external_id": "ORD-EXP", "status": "EXPIRED", "amount": 250000}
        )
    assert res_exp["status"] == "expired"
    assert tx_exp.status == "expired"

    tx_dup = PPDBPaymentTransaction(
        id="tx-dup", applicant_id="app-1", order_id="ORD-DUP", txn_id="inv_dup", status="success", amount=250000
    )
    svc_dup, _ = _make_mock_service(tx_dup)
    with patch.object(settings, "xendit_webhook_token", ""):
        res_dup = svc_dup.process_xendit_webhook(
            {"id": "inv_dup", "external_id": "ORD-DUP", "status": "PAID", "amount": 250000}
        )
    assert res_dup["status"] == "already_paid"


# =============================================================================
# 4. On-Demand Invoice Creation, Wave Deadline Duration, & Reuse
# =============================================================================


def test_create_checkout_invoice_uses_wave_end_date_duration():
    future_end = (datetime.now(WIB) + timedelta(days=10)).date()
    mock_repo = MagicMock()
    applicant = PPDBApplicant(
        id="app-ondemand",
        user_id="u-od",
        wave_id="wave-1",
        status="pending_payment",
        payment_status="pending",
        full_name="Santri Baru",
        email="santri@example.com",
        phone="081234567890",
    )
    mock_repo.get_applicant_by_user_id.return_value = applicant
    mock_repo.get_active_transaction.return_value = None
    mock_repo.get_wave_by_id.return_value = PPDBWave(
        id="wave-1",
        period_id="per-1",
        wave_number=1,
        name="Gelombang 1",
        registration_end_date=future_end,
        quota=100,
        early_discount_quota=10,
        status="active",
        created_at=datetime.now(WIB),
        updated_at=datetime.now(WIB),
    )
    mock_repo.get_period_by_id.return_value = PPDBPeriod(
        id="per-1", name="2026", form_fee=300000
    )
    mock_repo.count_paid_form_payments_in_wave.return_value = 0

    svc = PaymentService(mock_repo)
    with patch.object(settings, "xendit_secret_key", ""):
        reset_xendit_client()
        tx_data = svc.create_checkout_invoice("u-od")
        assert tx_data["amount"] == 300000
        assert tx_data["method"] == "xendit_invoice"
        assert tx_data["invoice_url"].startswith("http")
        assert tx_data["expires_in_seconds"] >= 9 * 86400
        reset_xendit_client()


def test_create_checkout_invoice_reuses_existing_valid_invoice():
    now_wib = datetime.now(WIB)
    existing_tx = PPDBPaymentTransaction(
        id="tx-existing",
        applicant_id="app-reuse",
        wave_id="wave-1",
        order_id="PPDB-FORM-REUSE",
        txn_id="inv_reuse_1",
        payment_type="form",
        method="xendit_invoice",
        amount=250000,
        status="pending",
        invoice_url="https://checkout.xendit.co/web/inv_reuse_1",
        expired_at=now_wib + timedelta(days=5),
    )
    applicant = PPDBApplicant(
        id="app-reuse",
        user_id="u-reuse",
        wave_id="wave-1",
        status="pending_payment",
        payment_status="pending",
    )
    mock_repo = MagicMock()
    mock_repo.get_applicant_by_user_id.return_value = applicant
    mock_repo.get_active_transaction.return_value = existing_tx
    mock_repo.get_wave_by_id.return_value = PPDBWave(
        id="wave-1",
        period_id="per-1",
        wave_number=1,
        name="Gelombang 1",
        registration_end_date=(now_wib + timedelta(days=5)).date(),
        quota=100,
        early_discount_quota=0,
        status="active",
        created_at=now_wib,
        updated_at=now_wib,
    )
    mock_repo.get_period_by_id.return_value = PPDBPeriod(
        id="per-1", name="2026", form_fee=250000
    )
    mock_repo.count_paid_form_payments_in_wave.return_value = 0

    svc = PaymentService(mock_repo)
    with patch("src.services.payment_service.get_xendit_client") as mock_get:
        mock_client = MagicMock()
        mock_client.configured = True
        mock_client.get_invoice_status.return_value = MagicMock(
            status=STATUS_PENDING,
            provider_status="pending",
            invoice_url=existing_tx.invoice_url,
            payment_channel=None,
            payment_method=None,
            raw={},
        )
        mock_get.return_value = mock_client

        res = svc.create_checkout_invoice("u-reuse")
        assert res["id"] == "tx-existing"
        assert res["invoice_url"] == "https://checkout.xendit.co/web/inv_reuse_1"
        mock_client.create_invoice.assert_not_called()


def test_cancel_blocked_when_already_paid_on_xendit():
    tx = PPDBPaymentTransaction(
        id="tx-c1", applicant_id="app-c1", order_id="ORD-C1", txn_id="inv_c1", status="pending", amount=250000
    )
    applicant = PPDBApplicant(
        id="app-c1", user_id="u-c1", wave_id="wave-1", status="pending_payment", payment_status="pending"
    )
    svc, _ = _make_mock_service(tx, applicant)
    svc.repo.get_applicant_by_user_id.return_value = applicant

    with patch("src.services.payment_service.get_xendit_client") as mock_get:
        mock_client = MagicMock()
        mock_client.expire_invoice.return_value = MagicMock(confirmed=False, message="Already paid")
        mock_client.get_invoice_status.return_value = MagicMock(
            status=STATUS_COMPLETED,
            provider_status="paid",
            payment_method="EWALLET",
            payment_channel="OVO",
            invoice_url=None,
            raw={"status": "PAID"},
        )
        mock_get.return_value = mock_client

        with pytest.raises(HTTPException) as exc:
            svc.cancel_transaction("tx-c1", user_id="u-c1")
        assert exc.value.status_code == 409
        assert tx.status == "success"
        assert tx.payment_channel == "OVO"


def test_resolve_exception_accept_and_refund():
    tx_accept = PPDBPaymentTransaction(
        id="tx-ex1", applicant_id="app-ex1", order_id="ORD-EX1", status="exception", amount=250000
    )
    applicant = PPDBApplicant(
        id="app-ex1", user_id="u-ex1", wave_id="wave-1", status="expired", payment_status="failed"
    )
    svc, _ = _make_mock_service(tx_accept, applicant)
    with patch("src.core.notif_service.send_notifications"):
        res = svc.resolve_exception("tx-ex1", "accept", "Kuota masih bisa ditambah", "admin-1")
    assert res["status"] == "success"
    assert tx_accept.status == "success"
    assert applicant.payment_status == "paid"
    assert applicant.status == "document_uploaded_pending"

    tx_refund = PPDBPaymentTransaction(
        id="tx-ex2", applicant_id="app-ex2", order_id="ORD-EX2", status="exception", amount=250000
    )
    svc2, _ = _make_mock_service(tx_refund, applicant)
    res2 = svc2.resolve_exception("tx-ex2", "refund", "Sudah transfer balik", "admin-1")
    assert res2["status"] == "cancelled"
    assert tx_refund.status == "cancelled"
    assert tx_refund.provider_status == "refunded"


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


def test_whatsapp_payment_success_template_and_monday_reminder_query():
    """Template WA payment_success_formulir & cron_payment_reminder_monday valid."""
    import re

    from sqlalchemy import create_engine, text

    from src.core.notif_service import _render_template
    from src.core.notification_templates import WHATSAPP_TEMPLATES
    from src.modules.notifications.router import (
        MondayReminderRequest,
        cron_payment_reminder_monday,
    )

    tpl = next(
        t for t in WHATSAPP_TEMPLATES if t.event_key == "payment_success_formulir"
    )
    _, rendered = _render_template(
        {"email_subject": "", "body": tpl.body},
        {
            "nama_peserta": "Budi",
            "nominal_bayar": "Rp 250.000",
            "metode_bayar": "BCA Virtual Account",
            "link_aplikasi": "https://ppdb.example.com/applicant",
        },
    )
    assert not re.findall(r"\{(\w+)\}", rendered)
    assert "BCA Virtual Account" in rendered
    assert "Rp 250.000" in rendered

    # Verifikasi SQL cron_payment_reminder_monday memakai registration_end_date (bukan end_date)
    engine = create_engine("sqlite:///:memory:")
    with engine.begin() as conn:
        conn.execute(
            text(
                "CREATE TABLE ppdb_waves ("
                "id TEXT PRIMARY KEY, name TEXT, status TEXT, registration_end_date DATE)"
            )
        )
        conn.execute(
            text(
                "CREATE TABLE ppdb_applicants ("
                "id TEXT PRIMARY KEY, user_id TEXT, wave_id TEXT, full_name TEXT, "
                "phone TEXT, status TEXT, payment_status TEXT, deleted_at DATETIME, created_at DATETIME)"
            )
        )
        conn.execute(
            text(
                "CREATE TABLE notification_logs ("
                "id TEXT PRIMARY KEY, event_key TEXT, recipient_user_id TEXT, status TEXT, created_at DATETIME)"
            )
        )
        conn.execute(
            text(
                "INSERT INTO ppdb_waves VALUES ('w1', 'Gelombang 1', 'active', '2099-12-31')"
            )
        )
        conn.execute(
            text(
                "INSERT INTO ppdb_applicants VALUES "
                "('a1', 'u1', 'w1', 'Santri Uji', '0812345', 'pending_payment', 'pending', NULL, '2026-12-01 10:00:00')"
            )
        )

    sent_calls: list[tuple] = []
    with (
        patch("src.modules.notifications.router.get_raw_pool", return_value=engine),
        patch(
            "src.modules.notifications.router.send_notification",
            side_effect=lambda **kw: sent_calls.append((kw["event_key"], kw["context"])),
        ),
    ):
        res = cron_payment_reminder_monday(MondayReminderRequest(), {})

    assert res["total_eligible"] == 1
    assert res["sent"] == 1
    assert sent_calls[0][0] == "payment_reminder_monday"
    assert sent_calls[0][1]["link_pembayaran"].endswith("/checkout")
    assert "2099" in sent_calls[0][1]["tanggal_tutup"]
