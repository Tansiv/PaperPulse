"""Keyword filtering and vector-based semantic search service."""

from __future__ import annotations

import logging
from typing import Any

import numpy as np
from sklearn.feature_extraction.text import HashingVectorizer
from sqlalchemy import or_
from sqlalchemy.orm import Session

from ..models import Document, DocumentEmbedding

logger = logging.getLogger(__name__)

EMBEDDING_DIM = 384
EMBEDDING_MODEL_NAME = "hashing-char-word-384"

_vectorizer = HashingVectorizer(
    n_features=EMBEDDING_DIM,
    analyzer="word",
    ngram_range=(1, 2),
    alternate_sign=False,
    norm="l2",
)


def compute_embedding(text: str) -> np.ndarray:
    """Compute a normalized 384-dim float32 embedding vector for text."""
    clean = (text or "").strip()
    if not clean:
        return np.zeros(EMBEDDING_DIM, dtype=np.float32)
    mat = _vectorizer.transform([clean])
    vec = mat.toarray()[0].astype(np.float32)
    norm = float(np.linalg.norm(vec))
    if norm > 0:
        vec /= norm
    return vec


def upsert_document_embedding(db: Session, doc: Document) -> None:
    """Generate and persist the semantic vector for a processed document."""
    parts = [
        doc.filename or "",
        doc.invoice_number or "",
        doc.supplier_name or "",
        doc.customer_name or "",
        doc.currency or "",
        str(doc.total) if doc.total is not None else "",
        (doc.extracted_text or "")[:15000],
    ]
    combined = " ".join(p for p in parts if p)
    vec = compute_embedding(combined)
    blob = vec.tobytes()

    existing = (
        db.query(DocumentEmbedding)
        .filter(DocumentEmbedding.document_id == doc.id)
        .first()
    )
    if existing:
        existing.model_name = EMBEDDING_MODEL_NAME
        existing.dimensions = EMBEDDING_DIM
        existing.vector_blob = blob
    else:
        db.add(
            DocumentEmbedding(
                document_id=doc.id,
                model_name=EMBEDDING_MODEL_NAME,
                dimensions=EMBEDDING_DIM,
                vector_blob=blob,
            )
        )


def search_documents(
    db: Session,
    *,
    q: str | None = None,
    mode: str = "hybrid",
    status: str | None = None,
    validation_status: str | None = None,
    needs_review: bool | None = None,
    file_type: str | None = None,
    supplier: str | None = None,
    date_from: str | None = None,
    date_to: str | None = None,
    min_total: float | None = None,
    max_total: float | None = None,
    limit: int = 50,
    offset: int = 0,
) -> tuple[int, list[dict[str, Any]]]:
    """Search and filter documents using keyword, semantic, or hybrid ranking."""
    query = db.query(Document)

    if status:
        query = query.filter(Document.status == status)
    if validation_status:
        query = query.filter(Document.validation_status == validation_status)
    if needs_review is not None:
        query = query.filter(Document.needs_review == needs_review)
    if file_type:
        query = query.filter(Document.file_type == file_type.lower().lstrip("."))
    if supplier:
        query = query.filter(Document.supplier_name.ilike(f"%{supplier}%"))
    if date_from:
        query = query.filter(Document.invoice_date >= date_from)
    if date_to:
        query = query.filter(Document.invoice_date <= date_to)
    if min_total is not None:
        query = query.filter(Document.total >= min_total)
    if max_total is not None:
        query = query.filter(Document.total <= max_total)

    if q and mode == "keyword":
        like = f"%{q}%"
        query = query.filter(
            or_(
                Document.filename.ilike(like),
                Document.invoice_number.ilike(like),
                Document.supplier_name.ilike(like),
                Document.customer_name.ilike(like),
                Document.extracted_text.ilike(like),
            )
        )

    candidates = query.order_by(Document.created_at.desc()).all()

    if not q or mode == "keyword":
        total = len(candidates)
        sliced = candidates[offset : offset + limit]
        return total, [
            {"document": doc, "score": 1.0 if q else None} for doc in sliced
        ]

    # Semantic or Hybrid scoring
    q_vec = compute_embedding(q)
    q_lower = q.lower()

    doc_ids = [d.id for d in candidates]
    emb_map: dict[str, np.ndarray] = {}
    if doc_ids:
        rows = (
            db.query(DocumentEmbedding)
            .filter(DocumentEmbedding.document_id.in_(doc_ids))
            .all()
        )
        for row in rows:
            emb_map[row.document_id] = np.frombuffer(row.vector_blob, dtype=np.float32)

    scored: list[tuple[float, Document]] = []
    for doc in candidates:
        vec = emb_map.get(doc.id)
        sem_score = float(np.dot(q_vec, vec)) if vec is not None and vec.shape == q_vec.shape else 0.0

        kw_score = 0.0
        haystack = " ".join(
            [
                doc.filename or "",
                doc.invoice_number or "",
                doc.supplier_name or "",
                doc.customer_name or "",
                (doc.extracted_text or "")[:5000],
            ]
        ).lower()
        if q_lower in haystack:
            kw_score = 1.0
        else:
            terms = [t for t in q_lower.split() if len(t) >= 2]
            if terms:
                hits = sum(1 for t in terms if t in haystack)
                kw_score = hits / len(terms)

        if mode == "semantic":
            final_score = sem_score
        else:  # hybrid
            final_score = 0.65 * sem_score + 0.35 * kw_score

        if mode == "semantic" or final_score > 0.05:
            scored.append((round(final_score, 4), doc))

    scored.sort(key=lambda item: item[0], reverse=True)
    total = len(scored)
    sliced = scored[offset : offset + limit]
    return total, [{"document": doc, "score": score} for score, doc in sliced]
