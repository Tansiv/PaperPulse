"""Document processing pipeline for PDF, image (JPG/PNG/TIFF), Excel (XLSX/XLS), and CSV."""

from __future__ import annotations

import logging
import os
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import cv2
import fitz  # PyMuPDF
import numpy as np
import pandas as pd
from PIL import Image, ImageSequence, UnidentifiedImageError

from ..config import settings

logger = logging.getLogger(__name__)

SUPPORTED_EXTENSIONS = {
    ".pdf",
    ".jpg",
    ".jpeg",
    ".png",
    ".tif",
    ".tiff",
    ".xlsx",
    ".xls",
    ".csv",
    ".txt",
    ".docx",
}


class DocumentProcessingError(Exception):
    """Raised when a document cannot be parsed or is corrupted/unsupported."""


@dataclass
class PageResult:
    page_number: int
    extraction_method: str  # digital | ocr | spreadsheet
    text: str
    ocr_confidence: float | None = None


@dataclass
class ProcessedDocument:
    file_type: str
    page_count: int
    full_text: str
    pages: list[PageResult] = field(default_factory=list)
    spreadsheet_tables: list[dict[str, Any]] = field(default_factory=list)
    mean_ocr_confidence: float | None = None


_ocr_engine = None


def _get_ocr_engine():
    """Lazy-load RapidOCR singleton so startup stays fast."""
    global _ocr_engine
    if _ocr_engine is None:
        from rapidocr_onnxruntime import RapidOCR

        _ocr_engine = RapidOCR()
    return _ocr_engine


def preprocess_image_for_ocr(image_rgb: np.ndarray) -> np.ndarray:
    """Enhance scans with bounded upscaling, deskewing, denoising and contrast normalization."""
    if image_rgb is None or image_rgb.size == 0:
        raise DocumentProcessingError("Empty image buffer")

    h, w = image_rgb.shape[:2]
    if w < 1600:
        scale = min(2.5, max(1.5, 1600.0 / max(w, 1)))
        image_rgb = cv2.resize(
            image_rgb,
            (int(w * scale), int(h * scale)),
            interpolation=cv2.INTER_CUBIC,
        )

    gray = cv2.cvtColor(image_rgb, cv2.COLOR_RGB2GRAY) if len(image_rgb.shape) == 3 else image_rgb
    # Estimate text-line skew from the foreground pixels and rotate only when
    # the signal is strong enough to avoid damaging already-correct scans.
    threshold = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)[1]
    points = cv2.findNonZero(threshold)
    if points is not None and len(points) > 80:
        angle = cv2.minAreaRect(points)[-1]
        if angle < -45:
            angle += 90
        if 0.7 <= abs(angle) <= 12:
            height, width = gray.shape[:2]
            matrix = cv2.getRotationMatrix2D((width / 2, height / 2), angle, 1.0)
            gray = cv2.warpAffine(
                gray, matrix, (width, height), borderMode=cv2.BORDER_REPLICATE
            )
    denoised = cv2.fastNlMeansDenoising(gray, None, h=6, templateWindowSize=5, searchWindowSize=11)
    # Unsharp mask to crisp up blurry text edges
    blurred = cv2.GaussianBlur(denoised, (0, 0), sigmaX=1.5)
    sharpened = cv2.addWeighted(denoised, 1.65, blurred, -0.65, 0)
    clahe = cv2.createCLAHE(clipLimit=2.5, tileGridSize=(8, 8))
    enhanced = clahe.apply(sharpened)
    return cv2.cvtColor(enhanced, cv2.COLOR_GRAY2RGB)


def run_ocr_on_image(image_rgb: np.ndarray) -> tuple[str, float | None]:
    """Run OCR on an RGB numpy array and return (text, mean_confidence)."""
    processed = preprocess_image_for_ocr(image_rgb)
    ocr = _get_ocr_engine()
    result, _ = ocr(processed)
    if not result:
        return "", None

    # Sort detections top-to-bottom, then left-to-right
    def _sort_key(item):
        box = item[0]
        y_top = min(pt[1] for pt in box)
        x_left = min(pt[0] for pt in box)
        return (round(y_top / 12), x_left)

    sorted_items = sorted(result, key=_sort_key)
    lines: list[str] = []
    confidences: list[float] = []
    current_y = None
    current_line: list[str] = []

    for box, text, conf in sorted_items:
        y_center = sum(pt[1] for pt in box) / len(box)
        if current_y is None or abs(y_center - current_y) <= 14:
            current_line.append(text.strip())
            current_y = y_center if current_y is None else (current_y + y_center) / 2
        else:
            if current_line:
                lines.append("  ".join(current_line))
            current_line = [text.strip()]
            current_y = y_center
        if conf is not None:
            confidences.append(float(conf))

    if current_line:
        lines.append("  ".join(current_line))

    mean_conf = round(sum(confidences) / len(confidences), 4) if confidences else None
    return "\n".join(lines), mean_conf


def process_pdf(file_path: Path) -> ProcessedDocument:
    """Process digital and scanned multi-page PDFs in bounded page batches."""
    try:
        doc = fitz.open(str(file_path))
    except Exception as exc:
        raise DocumentProcessingError(f"Failed to open PDF (possibly corrupted): {exc}") from exc

    if doc.is_encrypted:
        doc.close()
        raise DocumentProcessingError("PDF is password-protected / encrypted")

    page_count = len(doc)
    if page_count == 0:
        doc.close()
        raise DocumentProcessingError("PDF contains zero pages")

    pages: list[PageResult] = []
    batch_size = max(1, settings.PDF_PAGE_BATCH_SIZE)
    ocr_workers = min(4, os.cpu_count() or 2)

    try:
        for start in range(0, page_count, batch_size):
            end = min(start + batch_size, page_count)
            batch_results: dict[int, PageResult] = {}
            ocr_tasks: list[tuple[int, np.ndarray, str]] = []

            for idx in range(start, end):
                page = doc.load_page(idx)
                digital_text = (page.get_text("text") or "").strip()

                if len(digital_text) >= settings.PDF_TEXT_THRESHOLD:
                    batch_results[idx] = PageResult(
                        page_number=idx + 1,
                        extraction_method="digital",
                        text=digital_text,
                        ocr_confidence=None,
                    )
                else:
                    pix = page.get_pixmap(dpi=settings.OCR_DPI, alpha=False)
                    img = np.frombuffer(pix.samples, dtype=np.uint8).reshape(
                        pix.height, pix.width, pix.n
                    ).copy()
                    if pix.n == 1:
                        img = cv2.cvtColor(img, cv2.COLOR_GRAY2RGB)
                    ocr_tasks.append((idx, img, digital_text))

            if ocr_tasks:
                _get_ocr_engine()
                if len(ocr_tasks) == 1 or ocr_workers <= 1:
                    for idx, img, digital_text in ocr_tasks:
                        ocr_text, conf = run_ocr_on_image(img)
                        batch_results[idx] = PageResult(
                            page_number=idx + 1,
                            extraction_method="ocr",
                            text=ocr_text if ocr_text else digital_text,
                            ocr_confidence=conf,
                        )
                else:
                    with ThreadPoolExecutor(max_workers=ocr_workers) as pool:
                        futures = {
                            pool.submit(run_ocr_on_image, img): (idx, digital_text)
                            for idx, img, digital_text in ocr_tasks
                        }
                        for fut, (idx, digital_text) in futures.items():
                            ocr_text, conf = fut.result()
                            batch_results[idx] = PageResult(
                                page_number=idx + 1,
                                extraction_method="ocr",
                                text=ocr_text if ocr_text else digital_text,
                                ocr_confidence=conf,
                            )

            for idx in range(start, end):
                pages.append(batch_results[idx])
    finally:
        doc.close()

    full_text = "\n\n--- PAGE BREAK ---\n\n".join(
        f"[Page {p.page_number}]\n{p.text}" for p in pages if p.text.strip()
    )
    ocr_confs = [p.ocr_confidence for p in pages if p.ocr_confidence is not None]
    mean_ocr_conf = round(sum(ocr_confs) / len(ocr_confs), 4) if ocr_confs else None
    return ProcessedDocument(
        file_type="pdf",
        page_count=page_count,
        full_text=full_text,
        pages=pages,
        mean_ocr_confidence=mean_ocr_conf,
    )


def process_image(file_path: Path, ext: str) -> ProcessedDocument:
    """Process JPG, PNG, and multi-page TIFF images via OCR."""
    try:
        with Image.open(file_path) as img:
            img.verify()
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise DocumentProcessingError(f"Corrupted or invalid image file: {exc}") from exc

    pages: list[PageResult] = []
    try:
        with Image.open(file_path) as img:
            for idx, frame in enumerate(ImageSequence.Iterator(img), start=1):
                rgb = np.array(frame.convert("RGB"))
                ocr_text, conf = run_ocr_on_image(rgb)
                pages.append(
                    PageResult(
                        page_number=idx,
                        extraction_method="ocr",
                        text=ocr_text,
                        ocr_confidence=conf,
                    )
                )
    except Exception as exc:
        raise DocumentProcessingError(f"Failed to OCR image: {exc}") from exc

    full_text = "\n\n--- PAGE BREAK ---\n\n".join(
        f"[Page {p.page_number}]\n{p.text}" for p in pages if p.text.strip()
    )
    ocr_confs = [p.ocr_confidence for p in pages if p.ocr_confidence is not None]
    mean_ocr_conf = round(sum(ocr_confs) / len(ocr_confs), 4) if ocr_confs else None
    return ProcessedDocument(
        file_type=ext.lstrip("."),
        page_count=len(pages),
        full_text=full_text,
        pages=pages,
        mean_ocr_confidence=mean_ocr_conf,
    )


def _dataframe_to_text(sheet_name: str, df: pd.DataFrame) -> str:
    """Convert a DataFrame into readable text preserving headers and rows."""
    cleaned = df.dropna(how="all").dropna(axis=1, how="all").fillna("")
    lines = [f"[Sheet: {sheet_name}]"]
    if not cleaned.empty:
        headers = [str(c) for c in cleaned.columns]
        if not all(h.startswith("Unnamed:") for h in headers):
            lines.append(" | ".join(headers))
        for _, row in cleaned.iterrows():
            vals = [str(v).strip() for v in row.tolist()]
            if any(vals):
                lines.append(" | ".join(vals))
    return "\n".join(lines)


def process_spreadsheet(file_path: Path, ext: str) -> ProcessedDocument:
    """Process XLSX, XLS (multi-sheet), and CSV files."""
    pages: list[PageResult] = []
    tables: list[dict[str, Any]] = []

    try:
        if ext == ".csv":
            df = None
            last_err = None
            for enc in ("utf-8-sig", "utf-8", "latin-1"):
                try:
                    df = pd.read_csv(file_path, encoding=enc, sep=None, engine="python")
                    break
                except Exception as exc:
                    last_err = exc
            if df is None:
                raise DocumentProcessingError(f"Failed to parse CSV: {last_err}")
            sheets = {"Sheet1": df}
        else:
            engine = "openpyxl" if ext == ".xlsx" else "xlrd"
            sheets = pd.read_excel(file_path, sheet_name=None, engine=engine)
    except DocumentProcessingError:
        raise
    except Exception as exc:
        raise DocumentProcessingError(f"Corrupted or unreadable spreadsheet: {exc}") from exc

    if not sheets:
        raise DocumentProcessingError("Spreadsheet contains no sheets or data")

    for idx, (sheet_name, df) in enumerate(sheets.items(), start=1):
        text = _dataframe_to_text(str(sheet_name), df)
        pages.append(
            PageResult(
                page_number=idx,
                extraction_method="spreadsheet",
                text=text,
                ocr_confidence=None,
            )
        )
        cleaned = df.dropna(how="all").dropna(axis=1, how="all").fillna("")
        tables.append(
            {
                "sheet_name": str(sheet_name),
                "columns": [str(c) for c in cleaned.columns],
                "rows": cleaned.to_dict(orient="records"),
            }
        )

    full_text = "\n\n".join(p.text for p in pages if p.text.strip())
    return ProcessedDocument(
        file_type=ext.lstrip("."),
        page_count=len(pages),
        full_text=full_text,
        pages=pages,
        spreadsheet_tables=tables,
    )


def process_text_document(file_path: Path, ext: str) -> ProcessedDocument:
    """Extract plain text from TXT and paragraph/table text from DOCX."""
    try:
        if ext == ".txt":
            raw = file_path.read_bytes()
            text = None
            for encoding in ("utf-8-sig", "utf-8", "cp1252", "latin-1"):
                try:
                    text = raw.decode(encoding)
                    break
                except UnicodeDecodeError:
                    continue
            if text is None:
                raise DocumentProcessingError("Text file encoding is not supported")
        else:
            from docx import Document as WordDocument

            document = WordDocument(str(file_path))
            parts = [p.text for p in document.paragraphs if p.text.strip()]
            for table in document.tables:
                parts.extend(" | ".join(cell.text.strip() for cell in row.cells) for row in table.rows)
            text = "\n".join(parts)
    except DocumentProcessingError:
        raise
    except Exception as exc:
        raise DocumentProcessingError(f"Failed to parse {ext[1:].upper()} document: {exc}") from exc

    if not text.strip():
        raise DocumentProcessingError("Document contains no extractable text")
    return ProcessedDocument(
        file_type=ext.lstrip("."),
        page_count=1,
        full_text=text,
        pages=[PageResult(page_number=1, extraction_method="digital", text=text)],
    )


def process_document_file(file_path: Path) -> ProcessedDocument:
    """Route a document file to the appropriate processing pipeline."""
    if not file_path.exists() or file_path.stat().st_size == 0:
        raise DocumentProcessingError("File does not exist or is empty (0 bytes)")

    ext = file_path.suffix.lower()
    if ext not in SUPPORTED_EXTENSIONS:
        raise DocumentProcessingError(f"Unsupported file extension: {ext}")

    if ext == ".pdf":
        return process_pdf(file_path)
    if ext in {".jpg", ".jpeg", ".png", ".tif", ".tiff"}:
        return process_image(file_path, ext)
    if ext in {".txt", ".docx"}:
        return process_text_document(file_path, ext)
    return process_spreadsheet(file_path, ext)
