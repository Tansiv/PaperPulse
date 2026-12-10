"""SQLAlchemy ORM models for documents, pages, validation errors, history, and embeddings."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    LargeBinary,
    String,
    Text,
)
from sqlalchemy.orm import DeclarativeBase, relationship


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


class Document(Base):
    __tablename__ = "documents"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    batch_id = Column(String(36), index=True, nullable=True)
    owner_id = Column(String(128), nullable=True, index=True)
    filename = Column(String(512), nullable=False, index=True)
    file_path = Column(String(1024), nullable=False)
    file_type = Column(String(32), nullable=False, index=True)
    file_size = Column(Integer, nullable=False, default=0)
    sha256 = Column(String(64), nullable=False, index=True)
    page_count = Column(Integer, nullable=False, default=1)

    # Processing lifecycle
    status = Column(
        String(32), nullable=False, default="queued", index=True
    )  # queued | processing | completed | failed
    validation_status = Column(
        String(32), nullable=False, default="pending", index=True
    )  # pending | valid | warning | needs_review | invalid
    needs_review = Column(Boolean, nullable=False, default=False, index=True)
    processing_time_ms = Column(Integer, nullable=True)
    ocr_confidence = Column(Float, nullable=True)
    error_message = Column(Text, nullable=True)

    # Extracted raw & structured content
    extracted_text = Column(Text, nullable=True)
    structured_data = Column(JSON, nullable=True)

    # Denormalized indexed invoice fields for fast keyword/range filtering
    invoice_number = Column(String(128), nullable=True, index=True)
    invoice_date = Column(String(64), nullable=True, index=True)
    supplier_name = Column(String(256), nullable=True, index=True)
    customer_name = Column(String(256), nullable=True, index=True)
    subtotal = Column(Float, nullable=True)
    tax = Column(Float, nullable=True)
    total = Column(Float, nullable=True, index=True)
    currency = Column(String(16), nullable=True)

    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)
    updated_at = Column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    pages = relationship(
        "DocumentPage", back_populates="document", cascade="all, delete-orphan"
    )
    validation_errors = relationship(
        "ValidationErrorRecord", back_populates="document", cascade="all, delete-orphan"
    )
    processing_history = relationship(
        "ProcessingHistory", back_populates="document", cascade="all, delete-orphan"
    )
    embedding = relationship(
        "DocumentEmbedding",
        back_populates="document",
        uselist=False,
        cascade="all, delete-orphan",
    )


class DocumentPage(Base):
    __tablename__ = "document_pages"

    id = Column(Integer, primary_key=True, autoincrement=True)
    document_id = Column(
        String(36), ForeignKey("documents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    page_number = Column(Integer, nullable=False)
    extraction_method = Column(String(32), nullable=False)  # digital | ocr | spreadsheet
    text_content = Column(Text, nullable=True)
    ocr_confidence = Column(Float, nullable=True)

    document = relationship("Document", back_populates="pages")


class ValidationErrorRecord(Base):
    __tablename__ = "validation_errors"

    id = Column(Integer, primary_key=True, autoincrement=True)
    document_id = Column(
        String(36), ForeignKey("documents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    code = Column(String(64), nullable=False, index=True)
    severity = Column(String(16), nullable=False)  # error | warning | info
    field = Column(String(64), nullable=True)
    message = Column(Text, nullable=False)
    expected = Column(JSON, nullable=True)
    actual = Column(JSON, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    document = relationship("Document", back_populates="validation_errors")


class ProcessingHistory(Base):
    __tablename__ = "processing_history"

    id = Column(Integer, primary_key=True, autoincrement=True)
    document_id = Column(
        String(36), ForeignKey("documents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    stage = Column(String(64), nullable=False)  # upload | parse | ocr | extract | validate | manual_edit | reprocess
    status = Column(String(32), nullable=False)  # started | success | warning | failed
    message = Column(Text, nullable=False)
    details = Column(JSON, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    document = relationship("Document", back_populates="processing_history")


class DocumentEmbedding(Base):
    __tablename__ = "document_embeddings"

    id = Column(Integer, primary_key=True, autoincrement=True)
    document_id = Column(
        String(36),
        ForeignKey("documents.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    model_name = Column(String(128), nullable=False)
    dimensions = Column(Integer, nullable=False)
    vector_blob = Column(LargeBinary, nullable=False)
    updated_at = Column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    document = relationship("Document", back_populates="embedding")
