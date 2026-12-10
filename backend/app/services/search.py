"""Keyword filtering and dense transformer vector-index semantic search service."""

from __future__ import annotations

import logging
import os
import threading
from typing import Any

import numpy as np
from sqlalchemy import or_
from sqlalchemy.orm import Session

from ..config import settings
from ..models import Document, DocumentEmbedding

os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
logger = logging.getLogger(__name__)

EMBEDDING_DIM = 384
EMBEDDING_MODEL_NAME = settings.EMBEDDING_MODEL

_embedder = None
_embedder_lock = threading.Lock()


def _get_embedder():
    global _embedder
    if _embedder is None:
        with _embedder_lock:
            if _embedder is None:
                from fastembed import TextEmbedding

                _embedder = TextEmbedding(model_name=EMBEDDING_MODEL_NAME)
    return _embedder


class VectorIndex:
    """In-memory normalized vector index backed by persisted DocumentEmbedding blobs."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._doc_ids: list[str] = []
        self._id_to_pos: dict[str, int] = {}
        self._matrix: np.ndarray = np.zeros((0, EMBEDDING_DIM), dtype=np.float32)

    def clear(self) -> None:
        with self._lock:
            self._doc_ids.clear()
            self._id_to_pos.clear()
            self._matrix = np.zeros((0, EMBEDDING_DIM), dtype=np.float32)

    def upsert(self, doc_id: str, vec: np.ndarray) -> None:
        with self._lock:
            if doc_id in self._id_to_pos:
                pos = self._id_to_pos[doc_id]
                self._matrix[pos] = vec
            else:
                pos = len(self._doc_ids)
                self._doc_ids.append(doc_id)
                self._id_to_pos[doc_id] = pos
                row = vec.reshape(1, EMBEDDING_DIM)
                self._matrix = (
                    row if self._matrix.shape[0] == 0 else np.vstack([self._matrix, row])
                )

    def ensure_loaded(self, db: Session, candidate_ids: list[str]) -> None:
        missing = [did for did in candidate_ids if did not in self._id_to_pos]
        if not missing:
            return
        rows = (
            db.query(DocumentEmbedding)
            .filter(
                DocumentEmbedding.document_id.in_(missing),
                DocumentEmbedding.model_name == EMBEDDING_MODEL_NAME,
            )
            .all()
        )
        for row in rows:
            vec = np.frombuffer(row.vector_blob, dtype=np.float32).copy()
            if vec.shape == (EMBEDDING_DIM,):
                self.upsert(row.document_id, vec)

    def score_candidates(
        self, db: Session, q_vec: np.ndarray, candidate_ids: list[str]
    ) -> dict[str, float]:
        if not candidate_ids:
            return {}
        self.ensure_loaded(db, candidate_ids)
        with self._lock:
            indices = [self._id_to_pos[did] for did in candidate_ids if did in self._id_to_pos]
            if not indices:
                return {}
            matched_ids = [self._doc_ids[i] for i in indices]
            sub_matrix = self._matrix[indices]
            scores = sub_matrix @ q_vec
            return {did: float(sc) for did, sc in zip(matched_ids, scores)}


vector_index = VectorIndex()


def compute_embedding(text: str) -> np.ndarray:
    """Compute an L2-normalized 384-dim dense semantic embedding vector."""
    clean = (text or "").strip()
    if not clean:
        return np.zeros(EMBEDDING_DIM, dtype=np.float32)
    embedder = _get_embedder()
    vec = next(embedder.embed([clean[:8000]])).astype(np.float32)
    norm = float(np.linalg.norm(vec))
    if norm > 0:
        vec /= norm
    return vec


def upsert_document_embedding(db: Session, doc: Document) -> None:
    """Generate and persist the semantic vector and update the vector index."""
    parts = [
        doc.filename or "",
        doc.invoice_number or "",
        doc.supplier_name or "",
        doc.customer_name or "",
        doc.currency or "",
        str(doc.total) if doc.total is not None else "",
        (doc.extracted_text or "")[:8000],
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
    vector_index.upsert(doc.id, vec)


def search_documents(
    db: Session,
    *,
    owner_id: str | None = None,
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
    """Search and filter documents using keyword, semantic vector index, or hybrid ranking."""
    query = db.query(Document)
    if owner_id is not None:
        query = query.filter(Document.owner_id == owner_id)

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
        return total, [{"document": doc, "score": 1.0 if q else None} for doc in sliced]

    q_vec = compute_embedding(q)
    q_lower = q.lower()
    sem_scores = vector_index.score_candidates(db, q_vec, [d.id for d in candidates])
    min_sem = settings.SEMANTIC_MIN_SCORE

    scored: list[tuple[float, Document]] = []
    for doc in candidates:
        sem_score = sem_scores.get(doc.id, 0.0)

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
            if sem_score >= min_sem:
                scored.append((round(sem_score, 4), doc))
        else:  # hybrid
            if sem_score >= min_sem or kw_score > 0.0:
                final_score = 0.65 * sem_score + 0.35 * kw_score
                scored.append((round(final_score, 4), doc))

    scored.sort(key=lambda item: item[0], reverse=True)
    total = len(scored)
    sliced = scored[offset : offset + limit]
    return total, [{"document": doc, "score": score} for score, doc in sliced]
