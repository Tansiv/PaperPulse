"""Pydantic schemas for extraction, validation, API requests, and responses."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, Field


class LineItemSchema(BaseModel):
    description: str | None = None
    quantity: float | None = None
    unit_price: float | None = None
    amount: float | None = None


class ExtractedInvoiceSchema(BaseModel):
    invoice_number: str | None = None
    invoice_date: str | None = None
    supplier_name: str | None = None
    customer_name: str | None = None
    subtotal: float | None = None
    tax: float | None = None
    total: float | None = None
    currency: str | None = None
    line_items: list[LineItemSchema] = Field(default_factory=list)
    confidence: dict[str, float] = Field(default_factory=dict)
    extraction_method: str = "deterministic"


class ValidationIssueSchema(BaseModel):
    code: str
    severity: Literal["error", "warning", "info"]
    field: str | None = None
    message: str
    expected: Any = None
    actual: Any = None


class ProcessingHistorySchema(BaseModel):
    id: int
    stage: str
    status: str
    message: str
    details: dict[str, Any] | None = None
    created_at: datetime


class DocumentSummarySchema(BaseModel):
    id: str
    filename: str
    file_type: str
    file_size: int
    page_count: int
    status: str
    validation_status: str
    needs_review: bool
    processing_time_ms: int | None = None
    ocr_confidence: float | None = None
    error_message: str | None = None
    invoice_number: str | None = None
    invoice_date: str | None = None
    supplier_name: str | None = None
    customer_name: str | None = None
    subtotal: float | None = None
    tax: float | None = None
    total: float | None = None
    currency: str | None = None
    validation_error_count: int = 0
    created_at: datetime
    updated_at: datetime


class DocumentDetailSchema(DocumentSummarySchema):
    sha256: str
    extracted_text: str | None = None
    page_texts: list[dict[str, Any]] = Field(default_factory=list)
    structured_data: ExtractedInvoiceSchema | None = None
    validation_errors: list[ValidationIssueSchema] = Field(default_factory=list)
    processing_history: list[ProcessingHistorySchema] = Field(default_factory=list)


class AIReviewSchema(BaseModel):
    summary: str = Field(min_length=1, max_length=600)
    review_points: list[str] = Field(default_factory=list, max_length=6)
    suggested_actions: list[str] = Field(default_factory=list, max_length=5)
    disclaimer: str = "AI guidance only. Verify all amounts against the source document."


class UploadResponseSchema(BaseModel):
    batch_id: str
    documents: list[DocumentSummarySchema]
    message: str


class ManualCorrectionRequest(BaseModel):
    invoice_number: str | None = None
    invoice_date: str | None = None
    supplier_name: str | None = None
    customer_name: str | None = None
    subtotal: float | None = None
    tax: float | None = None
    total: float | None = None
    currency: str | None = None
    line_items: list[LineItemSchema] | None = None
    reviewer_note: str | None = None


class SearchResponseSchema(BaseModel):
    total: int
    mode: Literal["keyword", "semantic", "hybrid"]
    results: list[dict[str, Any]]


class CrossVerifyDiscrepancy(BaseModel):
    invoice_number: str
    comparison_type: Literal["pdf-pdf", "pdf-excel", "spreadsheet-spreadsheet", "mixed"]
    doc_a_id: str
    doc_a_filename: str
    doc_a_type: str
    doc_b_id: str
    doc_b_filename: str
    doc_b_type: str
    field: str
    value_a: Any
    value_b: Any
    severity: Literal["error", "warning"]
    message: str


class CrossVerifyResponse(BaseModel):
    total_invoices_checked: int
    matched_pairs: int
    discrepancy_count: int
    discrepancies: list[CrossVerifyDiscrepancy]
