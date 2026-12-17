from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest
from fastapi import HTTPException

from src.services.ppdb_service import PPDBService


def _make_service(docs: list[dict]):
    repo = MagicMock()
    repo.get_applicant_by_id.return_value = SimpleNamespace(
        id="app-1",
        full_name="Calon Santri Uji",
        user_id="user-1",
        wave_id="wave-1",
        status="document_uploaded_pending",
        rejection_reason=None,
    )
    repo.get_applicant_documents.return_value = docs
    return PPDBService(repo), repo


def test_verify_documents_rejects_approve_when_no_documents_uploaded():
    service, repo = _make_service(docs=[])

    with pytest.raises(HTTPException) as exc_info:
        service.verify_applicant_documents("app-1", "document_approved", None)

    assert exc_info.value.status_code == 400
    assert "belum mengunggah dokumen" in exc_info.value.detail.lower()
    repo.update_applicant.assert_not_called()


def test_verify_documents_rejects_reject_when_no_documents_uploaded():
    service, repo = _make_service(docs=[])

    with pytest.raises(HTTPException) as exc_info:
        service.verify_applicant_documents(
            "app-1", "document_rejected", "Berkas buram"
        )

    assert exc_info.value.status_code == 400
    assert "belum mengunggah dokumen" in exc_info.value.detail.lower()
    repo.update_applicant.assert_not_called()


def test_verify_documents_allows_rejection_when_at_least_one_document_uploaded():
    service, repo = _make_service(
        docs=[{"id": "doc-1", "doc_type": "NISN", "public_url": "https://x/nisn.pdf"}]
    )

    result = service.verify_applicant_documents(
        "app-1", "document_rejected", "• NISN: Foto buram"
    )

    assert result["status"] == "document_rejected"
    repo.update_applicant.assert_called_once()
