"""End-to-end document processing pipeline and background worker pool."""

from __future__ import annotations

import logging
import re
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from ..config import settings
from ..database import SessionLocal
from ..models import (
    Document,
    DocumentPage,
    ProcessingHistory,
    ValidationErrorRecord,
)
from ..schemas import ValidationIssueSchema
from .document_processor import DocumentProcessingError, process_document_file
from .extractor import extract_invoice_info
from .search import upsert_document_embedding
from .validator import validate_invoice

logger = logging.getLogger(__name__)

_executor = ThreadPoolExecutor(max_workers=settings.MAX_WORKERS, thread_name_prefix="docintel-worker")


def _sanitize_error_message(msg: str) -> str:
    """Strip local server filesystem paths from user-facing error messages."""
    # Redact Windows drive paths (including escaped \\) and Unix paths
    cleaned = re.sub(r"[A-Za-z]:(?:\\+|/)+(?:[^\\/:*?\"<>|\r\n']+(?:\\+|/)+)*", "", msg)
    cleaned = re.sub(r"/(?:[^/\s']+/)+", "", cleaned)
    return cleaned.strip()


def _log_history(
    db,
    document_id: str,
    stage: str,
    status: str,
    message: str,
    details: dict | None = None,
) -> None:
    db.add(
        ProcessingHistory(
            document_id=document_id,
            stage=stage,
            status=status,
            message=message,
            details=details,
        )
    )


def run_document_pipeline(document_id: str) -> None:
    """Execute parse -> OCR -> AI extraction -> validation -> embedding for a document."""
    start_ts = time.perf_counter()
    db = SessionLocal()
    try:
        doc = db.query(Document).filter(Document.id == document_id).first()
        if not doc:
            logger.warning("Document %s not found for processing", document_id)
            return

        doc.status = "processing"
        doc.error_message = None
        _log_history(db, doc.id, "pipeline", "started", f"Started processing {doc.filename}")
        db.commit()

        # 1. Document parsing & OCR
        processed = process_document_file(Path(doc.file_path))
        doc.file_type = processed.file_type
        doc.page_count = processed.page_count
        doc.extracted_text = processed.full_text
        doc.ocr_confidence = processed.mean_ocr_confidence

        # Replace existing pages on reprocess
        db.query(DocumentPage).filter(DocumentPage.document_id == doc.id).delete()
        for page in processed.pages:
            db.add(
                DocumentPage(
                    document_id=doc.id,
                    page_number=page.page_number,
                    extraction_method=page.extraction_method,
                    text_content=page.text,
                    ocr_confidence=page.ocr_confidence,
                )
            )
        _log_history(
            db,
            doc.id,
            "parse",
            "success",
            f"Extracted {processed.page_count} page(s) from {processed.file_type}",
        )

        # 2. AI / Structured Extraction
        extracted = extract_invoice_info(
            processed.full_text,
            spreadsheet_tables=processed.spreadsheet_tables,
        )
        doc.structured_data = extracted.model_dump()
        doc.invoice_number = extracted.invoice_number
        doc.invoice_date = extracted.invoice_date
        doc.supplier_name = extracted.supplier_name
        doc.customer_name = extracted.customer_name
        doc.subtotal = extracted.subtotal
        doc.tax = extracted.tax
        doc.total = extracted.total
        doc.currency = extracted.currency
        _log_history(
            db,
            doc.id,
            "extract",
            "success",
            f"Extracted invoice fields via {extracted.extraction_method}",
        )

        # 3. Validation
        issues, val_status, needs_review = validate_invoice(
            extracted, db=db, current_doc_id=doc.id, owner_id=doc.owner_id
        )
        used_ocr = any(p.extraction_method == "ocr" for p in processed.pages)
        if used_ocr and (
            processed.mean_ocr_confidence is None
            or processed.mean_ocr_confidence < settings.OCR_CONFIDENCE_THRESHOLD
        ):
            issues.append(
                ValidationIssueSchema(
                    code="LOW_OCR_CONFIDENCE",
                    severity="warning",
                    field="ocr_confidence",
                    message=(
                        f"Low OCR confidence ({processed.mean_ocr_confidence}); "
                        "manual review required"
                    ),
                    expected=f">= {settings.OCR_CONFIDENCE_THRESHOLD}",
                    actual=processed.mean_ocr_confidence,
                )
            )
            needs_review = True
            if val_status == "valid":
                val_status = "needs_review"
        db.query(ValidationErrorRecord).filter(
            ValidationErrorRecord.document_id == doc.id
        ).delete()
        for issue in issues:
            db.add(
                ValidationErrorRecord(
                    document_id=doc.id,
                    code=issue.code,
                    severity=issue.severity,
                    field=issue.field,
                    message=issue.message,
                    expected=issue.expected,
                    actual=issue.actual,
                )
            )
        doc.validation_status = val_status
        doc.needs_review = needs_review
        _log_history(
            db,
            doc.id,
            "validate",
            "warning" if issues else "success",
            f"Validation finished: {val_status} ({len(issues)} issue(s))",
        )

        # 4. Semantic Embedding
        upsert_document_embedding(db, doc)

        elapsed_ms = int((time.perf_counter() - start_ts) * 1000)
        doc.status = "completed"
        doc.processing_time_ms = elapsed_ms
        _log_history(
            db,
            doc.id,
            "pipeline",
            "success",
            f"Completed processing in {elapsed_ms} ms",
        )
        db.commit()

    except DocumentProcessingError as exc:
        db.rollback()
        doc = db.query(Document).filter(Document.id == document_id).first()
        if doc:
            safe_err = _sanitize_error_message(str(exc))
            doc.status = "failed"
            doc.error_message = safe_err
            doc.validation_status = "invalid"
            doc.needs_review = True
            doc.processing_time_ms = int((time.perf_counter() - start_ts) * 1000)
            _log_history(db, doc.id, "pipeline", "failed", safe_err)
            db.commit()
    except Exception as exc:
        logger.exception("Unexpected error processing document %s", document_id)
        db.rollback()
        doc = db.query(Document).filter(Document.id == document_id).first()
        if doc:
            safe_err = _sanitize_error_message(f"Internal processing error: {exc}")
            doc.status = "failed"
            doc.error_message = safe_err
            doc.validation_status = "invalid"
            doc.needs_review = True
            doc.processing_time_ms = int((time.perf_counter() - start_ts) * 1000)
            _log_history(db, doc.id, "pipeline", "failed", safe_err)
            db.commit()
    finally:
        db.close()


def enqueue_document_job(document_id: str) -> None:
    """Submit a document processing job to the background worker pool."""
    _executor.submit(run_document_pipeline, document_id)


def recover_pending_jobs() -> int:
    """Re-enqueue queued or interrupted processing jobs after a server restart."""
    db = SessionLocal()
    try:
        pending = (
            db.query(Document)
            .filter(Document.status.in_(["queued", "processing"]))
            .all()
        )
        doc_ids: list[str] = []
        for doc in pending:
            doc.status = "queued"
            _log_history(
                db,
                doc.id,
                "recovery",
                "started",
                "Recovered unfinished job after server restart",
            )
            doc_ids.append(doc.id)
        db.commit()
    finally:
        db.close()

    for did in doc_ids:
        enqueue_document_job(did)
    return len(doc_ids)
