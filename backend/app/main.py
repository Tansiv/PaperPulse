"""FastAPI REST API for the AI-Powered Document Intelligence System."""

from __future__ import annotations

import hashlib
import re
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

from fastapi import Depends, FastAPI, File, Header, HTTPException, Query, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func
from sqlalchemy.orm import Session

from .config import settings
from .database import get_db, init_db
from .models import (
    Document,
    ProcessingHistory,
    ValidationErrorRecord,
)
from .schemas import (
    CrossVerifyResponse,
    DocumentDetailSchema,
    DocumentSummarySchema,
    ExtractedInvoiceSchema,
    ManualCorrectionRequest,
    ProcessingHistorySchema,
    SearchResponseSchema,
    UploadResponseSchema,
    ValidationIssueSchema,
)
from .services.document_processor import SUPPORTED_EXTENSIONS
from .services.pipeline import enqueue_document_job, recover_pending_jobs
from .services.search import search_documents, upsert_document_embedding
from .services.validator import cross_verify_documents, validate_invoice


def verify_api_key(x_api_key: str | None = Header(default=None)) -> None:
    """Enforce optional API key when configured in environment."""
    if settings.API_KEY and x_api_key != settings.API_KEY:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing X-API-Key",
        )


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    recover_pending_jobs()
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    lifespan=lifespan,
    dependencies=[Depends(verify_api_key)],
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _sanitize_filename(name: str) -> str:
    base = Path(name or "upload").name
    cleaned = re.sub(r"[^A-Za-z0-9._\- ]", "_", base).strip()
    return cleaned or "document"


def _to_summary(doc: Document) -> DocumentSummarySchema:
    return DocumentSummarySchema(
        id=doc.id,
        filename=doc.filename,
        file_type=doc.file_type,
        file_size=doc.file_size,
        page_count=doc.page_count,
        status=doc.status,
        validation_status=doc.validation_status,
        needs_review=doc.needs_review,
        processing_time_ms=doc.processing_time_ms,
        ocr_confidence=doc.ocr_confidence,
        error_message=doc.error_message,
        invoice_number=doc.invoice_number,
        invoice_date=doc.invoice_date,
        supplier_name=doc.supplier_name,
        customer_name=doc.customer_name,
        subtotal=doc.subtotal,
        tax=doc.tax,
        total=doc.total,
        currency=doc.currency,
        validation_error_count=len(doc.validation_errors),
        created_at=doc.created_at,
        updated_at=doc.updated_at,
    )


def _to_detail(doc: Document) -> DocumentDetailSchema:
    summary = _to_summary(doc)
    structured = (
        ExtractedInvoiceSchema.model_validate(doc.structured_data)
        if doc.structured_data
        else None
    )
    pages = [
        {
            "page_number": p.page_number,
            "extraction_method": p.extraction_method,
            "text_content": p.text_content,
            "ocr_confidence": p.ocr_confidence,
        }
        for p in sorted(doc.pages, key=lambda x: x.page_number)
    ]
    errors = [
        ValidationIssueSchema(
            code=e.code,
            severity=e.severity,  # type: ignore[arg-type]
            field=e.field,
            message=e.message,
            expected=e.expected,
            actual=e.actual,
        )
        for e in doc.validation_errors
    ]
    history = [
        ProcessingHistorySchema(
            id=h.id,
            stage=h.stage,
            status=h.status,
            message=h.message,
            details=h.details,
            created_at=h.created_at,
        )
        for h in sorted(doc.processing_history, key=lambda x: x.created_at)
    ]
    return DocumentDetailSchema(
        **summary.model_dump(),
        sha256=doc.sha256,
        extracted_text=doc.extracted_text,
        page_texts=pages,
        structured_data=structured,
        validation_errors=errors,
        processing_history=history,
    )


@app.get("/api/health")
def health_check():
    return {"status": "ok", "service": settings.APP_NAME, "version": settings.APP_VERSION}


@app.get("/api/stats")
def get_stats(db: Session = Depends(get_db)):
    total = db.query(func.count(Document.id)).scalar() or 0
    queued = db.query(func.count(Document.id)).filter(Document.status == "queued").scalar() or 0
    processing = (
        db.query(func.count(Document.id)).filter(Document.status == "processing").scalar() or 0
    )
    completed = (
        db.query(func.count(Document.id)).filter(Document.status == "completed").scalar() or 0
    )
    failed = db.query(func.count(Document.id)).filter(Document.status == "failed").scalar() or 0
    needs_review = (
        db.query(func.count(Document.id)).filter(Document.needs_review.is_(True)).scalar() or 0
    )
    avg_ms = (
        db.query(func.avg(Document.processing_time_ms))
        .filter(Document.status == "completed")
        .scalar()
    )
    return {
        "total": total,
        "queued": queued,
        "processing": processing,
        "completed": completed,
        "failed": failed,
        "needs_review": needs_review,
        "avg_processing_time_ms": round(float(avg_ms), 1) if avg_ms is not None else None,
    }


@app.post(
    "/api/documents/upload",
    response_model=UploadResponseSchema,
    status_code=status.HTTP_202_ACCEPTED,
)
async def upload_documents(
    files: list[UploadFile] = File(...),
    db: Session = Depends(get_db),
):
    if not files:
        raise HTTPException(status_code=400, detail="No files provided")

    batch_id = str(uuid.uuid4())
    max_bytes = settings.MAX_FILE_SIZE_MB * 1024 * 1024
    created_docs: list[Document] = []

    for upload in files:
        safe_name = _sanitize_filename(upload.filename or "document")
        ext = Path(safe_name).suffix.lower()
        doc_id = str(uuid.uuid4())

        content = await upload.read()
        if len(content) > max_bytes:
            raise HTTPException(
                status_code=413,
                detail=f"File '{safe_name}' exceeds {settings.MAX_FILE_SIZE_MB} MB limit",
            )

        sha256 = hashlib.sha256(content).hexdigest()
        dest_path = settings.UPLOAD_DIR / f"{doc_id}_{safe_name}"
        dest_path.write_bytes(content)

        is_supported = ext in SUPPORTED_EXTENSIONS
        doc = Document(
            id=doc_id,
            batch_id=batch_id,
            filename=safe_name,
            file_path=str(dest_path),
            file_type=ext.lstrip(".") or "unknown",
            file_size=len(content),
            sha256=sha256,
            status="queued" if is_supported else "failed",
            validation_status="pending" if is_supported else "invalid",
            needs_review=not is_supported,
            error_message=None if is_supported else f"Unsupported file extension: {ext}",
        )
        db.add(doc)
        db.flush()
        db.add(
            ProcessingHistory(
                document_id=doc.id,
                stage="upload",
                status="success" if is_supported else "failed",
                message=(
                    f"Uploaded {safe_name} ({len(content)} bytes)"
                    if is_supported
                    else f"Rejected unsupported extension '{ext}'"
                ),
            )
        )
        created_docs.append(doc)

    db.commit()
    for doc in created_docs:
        db.refresh(doc)
        if doc.status == "queued":
            enqueue_document_job(doc.id)

    return UploadResponseSchema(
        batch_id=batch_id,
        documents=[_to_summary(d) for d in created_docs],
        message=f"Accepted {len(created_docs)} document(s) for processing",
    )


@app.get("/api/documents", response_model=list[DocumentSummarySchema])
def list_documents(
    status_filter: str | None = Query(default=None, alias="status"),
    validation_status: str | None = None,
    needs_review: bool | None = None,
    batch_id: str | None = None,
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    query = db.query(Document)
    if status_filter:
        query = query.filter(Document.status == status_filter)
    if validation_status:
        query = query.filter(Document.validation_status == validation_status)
    if needs_review is not None:
        query = query.filter(Document.needs_review == needs_review)
    if batch_id:
        query = query.filter(Document.batch_id == batch_id)

    docs = (
        query.order_by(Document.created_at.desc()).offset(offset).limit(limit).all()
    )
    return [_to_summary(d) for d in docs]


@app.get("/api/documents/search", response_model=SearchResponseSchema)
def search_docs_endpoint(
    q: str | None = None,
    mode: Literal["keyword", "semantic", "hybrid"] = "hybrid",
    status_filter: str | None = Query(default=None, alias="status"),
    validation_status: str | None = None,
    needs_review: bool | None = None,
    file_type: str | None = None,
    supplier: str | None = None,
    date_from: str | None = None,
    date_to: str | None = None,
    min_total: float | None = None,
    max_total: float | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    total, hits = search_documents(
        db,
        q=q,
        mode=mode,
        status=status_filter,
        validation_status=validation_status,
        needs_review=needs_review,
        file_type=file_type,
        supplier=supplier,
        date_from=date_from,
        date_to=date_to,
        min_total=min_total,
        max_total=max_total,
        limit=limit,
        offset=offset,
    )
    return SearchResponseSchema(
        total=total,
        mode=mode,
        results=[
            {
                "score": h["score"],
                "document": _to_summary(h["document"]).model_dump(),
            }
            for h in hits
        ],
    )


@app.get("/api/documents/{doc_id}", response_model=DocumentDetailSchema)
def get_document(doc_id: str, db: Session = Depends(get_db)):
    doc = db.query(Document).filter(Document.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    return _to_detail(doc)


@app.get("/api/documents/{doc_id}/status")
def get_document_status(doc_id: str, db: Session = Depends(get_db)):
    doc = db.query(Document).filter(Document.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    return {
        "id": doc.id,
        "filename": doc.filename,
        "status": doc.status,
        "validation_status": doc.validation_status,
        "needs_review": doc.needs_review,
        "processing_time_ms": doc.processing_time_ms,
        "error_message": doc.error_message,
    }


@app.patch("/api/documents/{doc_id}/corrections", response_model=DocumentDetailSchema)
def apply_manual_corrections(
    doc_id: str,
    payload: ManualCorrectionRequest,
    db: Session = Depends(get_db),
):
    doc = db.query(Document).filter(Document.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    base = (
        ExtractedInvoiceSchema.model_validate(doc.structured_data)
        if doc.structured_data
        else ExtractedInvoiceSchema(extraction_method="manual")
    )

    update_data = payload.model_dump(exclude_unset=True, exclude={"reviewer_note"})
    for field, val in update_data.items():
        setattr(base, field, val)

    doc.structured_data = base.model_dump()
    doc.invoice_number = base.invoice_number
    doc.invoice_date = base.invoice_date
    doc.supplier_name = base.supplier_name
    doc.customer_name = base.customer_name
    doc.subtotal = base.subtotal
    doc.tax = base.tax
    doc.total = base.total
    doc.currency = base.currency

    issues, val_status, needs_review = validate_invoice(base, db=db, current_doc_id=doc.id)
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
    upsert_document_embedding(db, doc)

    note = f" ({payload.reviewer_note})" if payload.reviewer_note else ""
    db.add(
        ProcessingHistory(
            document_id=doc.id,
            stage="manual_edit",
            status="success",
            message=f"Manual correction applied{note}; validation={val_status}",
            details={"updated_fields": list(update_data.keys())},
        )
    )
    db.commit()
    db.refresh(doc)
    return _to_detail(doc)


@app.post("/api/documents/{doc_id}/reprocess", response_model=DocumentSummarySchema)
def reprocess_document(doc_id: str, db: Session = Depends(get_db)):
    doc = db.query(Document).filter(Document.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    doc.status = "queued"
    doc.error_message = None
    doc.validation_status = "pending"
    db.add(
        ProcessingHistory(
            document_id=doc.id,
            stage="reprocess",
            status="started",
            message="Re-queued document for processing",
        )
    )
    db.commit()
    db.refresh(doc)
    enqueue_document_job(doc.id)
    return _to_summary(doc)


@app.post("/api/documents/reprocess-failed")
def reprocess_failed_documents(db: Session = Depends(get_db)):
    failed_docs = db.query(Document).filter(Document.status == "failed").all()
    for doc in failed_docs:
        doc.status = "queued"
        doc.error_message = None
        doc.validation_status = "pending"
        db.add(
            ProcessingHistory(
                document_id=doc.id,
                stage="reprocess",
                status="started",
                message="Batch re-queued failed document",
            )
        )
    db.commit()
    for doc in failed_docs:
        enqueue_document_job(doc.id)
    return {"requeued_count": len(failed_docs), "document_ids": [d.id for d in failed_docs]}


@app.delete("/api/documents/{doc_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(doc_id: str, db: Session = Depends(get_db)):
    doc = db.query(Document).filter(Document.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    file_path = Path(doc.file_path)
    db.delete(doc)
    db.commit()
    if file_path.exists():
        file_path.unlink(missing_ok=True)
    return None


@app.get("/api/cross-verify", response_model=CrossVerifyResponse)
def cross_verify_endpoint(db: Session = Depends(get_db)):
    return cross_verify_documents(db)
