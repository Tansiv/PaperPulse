"""Comprehensive automated test suite for DocIntel AI."""

from __future__ import annotations

import io
import os
import time
from pathlib import Path

import numpy as np
import openpyxl
import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw, ImageFilter
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas

# Use isolated test DB & uploads before importing app
os.environ["DATABASE_URL"] = "sqlite:///./data/test_docintel.db"
os.environ["LLM_PROVIDER"] = "none"

from app.database import Base, engine, SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.schemas import ExtractedInvoiceSchema, LineItemSchema  # noqa: E402
from app.services.document_processor import (  # noqa: E402
    DocumentProcessingError,
    process_document_file,
)
from app.services.extractor import extract_invoice_info  # noqa: E402
from app.services.validator import validate_invoice  # noqa: E402


@pytest.fixture(autouse=True)
def reset_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield


def _make_digital_pdf(path: Path, pages: list[list[str]]) -> Path:
    c = canvas.Canvas(str(path), pagesize=letter)
    for page_lines in pages:
        y = 750
        for line in page_lines:
            c.drawString(50, y, line)
            y -= 18
        c.showPage()
    c.save()
    return path


def _make_invoice_image(path: Path, lines: list[str], noisy: bool = False) -> Path:
    img = Image.new("RGB", (1100, 750), color=(255, 255, 255))
    draw = ImageDraw.Draw(img)
    y = 40
    for line in lines:
        draw.text((40, y), line, fill=(15, 15, 15))
        y += 38
    if noisy:
        arr = np.array(img, dtype=np.int16)
        rng = np.random.default_rng(42)
        noise = rng.integers(-18, 19, size=arr.shape)
        arr = np.clip(arr + noise, 0, 255).astype(np.uint8)
        img = Image.fromarray(arr).filter(ImageFilter.GaussianBlur(radius=0.6))
    img.save(path)
    return path


def test_digital_multipage_pdf_processing(tmp_path: Path):
    pdf_path = _make_digital_pdf(
        tmp_path / "digital_multi.pdf",
        [
            [
                "INVOICE",
                "Supplier: Acme Cloud Services Inc.",
                "Invoice Number: INV-2026-101",
                "Invoice Date: 2026-03-15",
                "Bill To: Horizon Retail Ltd.",
            ],
            [
                "Cloud Hosting   2   150.00   300.00",
                "Support Plan    1   100.00   100.00",
                "Subtotal: $400.00",
                "Tax: $40.00",
                "Total: $440.00",
            ],
        ],
    )
    processed = process_document_file(pdf_path)
    assert processed.file_type == "pdf"
    assert processed.page_count == 2
    assert processed.pages[0].extraction_method == "digital"
    assert "INV-2026-101" in processed.full_text

    extracted = extract_invoice_info(processed.full_text)
    assert extracted.invoice_number == "INV-2026-101"
    assert extracted.invoice_date == "2026-03-15"
    assert extracted.supplier_name == "Acme Cloud Services Inc."
    assert extracted.customer_name == "Horizon Retail Ltd."
    assert extracted.subtotal == 400.0
    assert extracted.tax == 40.0
    assert extracted.total == 440.0
    assert extracted.currency == "USD"
    assert len(extracted.line_items) == 2


def test_ocr_poor_quality_image_and_multipage_tiff(tmp_path: Path):
    img_path = _make_invoice_image(
        tmp_path / "noisy_receipt.png",
        [
            "Supplier: Nova Logistics LLC",
            "Invoice Number: INV-8891",
            "Invoice Date: 2026-04-01",
            "Total: USD 250.00",
        ],
        noisy=True,
    )
    processed = process_document_file(img_path)
    assert processed.file_type == "png"
    assert processed.page_count == 1
    assert processed.pages[0].extraction_method == "ocr"
    assert "INV-8891" in processed.full_text or "8891" in processed.full_text

    # Multi-frame TIFF
    p1 = Image.new("RGB", (900, 300), "white")
    ImageDraw.Draw(p1).text((30, 40), "Invoice Number: TIFF-001", fill="black")
    p2 = Image.new("RGB", (900, 300), "white")
    ImageDraw.Draw(p2).text((30, 40), "Total: $99.00", fill="black")
    tiff_path = tmp_path / "multi.tiff"
    p1.save(tiff_path, save_all=True, append_images=[p2])

    tiff_res = process_document_file(tiff_path)
    assert tiff_res.page_count == 2
    assert "TIFF-001" in tiff_res.full_text


def test_multisheet_xlsx_and_csv_processing(tmp_path: Path):
    xlsx_path = tmp_path / "invoice_multi.xlsx"
    wb = openpyxl.Workbook()
    ws1 = wb.active
    ws1.title = "Summary"
    ws1.append(["Field", "Value"])
    ws1.append(["Invoice Number", "INV-XLS-500"])
    ws1.append(["Invoice Date", "2026-05-10"])
    ws1.append(["Supplier", "Apex Hardware Co."])
    ws1.append(["Customer", "Metro Builders"])
    ws1.append(["Subtotal", 500.00])
    ws1.append(["Tax", 50.00])
    ws1.append(["Total", 550.00])
    ws1.append(["Currency", "USD"])

    ws2 = wb.create_sheet("LineItems")
    ws2.append(["Description", "Quantity", "Unit Price", "Amount"])
    ws2.append(["Industrial Drill", 2, 200.00, 400.00])
    ws2.append(["Safety Kit", 2, 50.00, 100.00])
    wb.save(xlsx_path)

    processed = process_document_file(xlsx_path)
    assert processed.page_count == 2
    extracted = extract_invoice_info(processed.full_text, processed.spreadsheet_tables)
    assert extracted.invoice_number == "INV-XLS-500"
    assert extracted.subtotal == 500.0
    assert extracted.tax == 50.0
    assert extracted.total == 550.0
    assert len(extracted.line_items) == 2

    # CSV
    csv_path = tmp_path / "invoice.csv"
    csv_path.write_text(
        "Description,Quantity,Unit Price,Amount,Invoice Number,Supplier,Subtotal,Tax,Total,Currency\n"
        "Consulting,5,100,500,INV-CSV-1,Delta Advisory,500,25,525,USD\n",
        encoding="utf-8",
    )
    csv_proc = process_document_file(csv_path)
    csv_ext = extract_invoice_info(csv_proc.full_text, csv_proc.spreadsheet_tables)
    assert csv_ext.invoice_number == "INV-CSV-1"
    assert csv_ext.total == 525.0


def test_corrupted_and_empty_files(tmp_path: Path):
    bad_pdf = tmp_path / "corrupt.pdf"
    bad_pdf.write_bytes(b"%PDF-1.4\nnot-a-valid-pdf-stream")
    with pytest.raises(DocumentProcessingError):
        process_document_file(bad_pdf)

    bad_img = tmp_path / "corrupt.png"
    bad_img.write_bytes(b"corrupted-png-bytes")
    with pytest.raises(DocumentProcessingError):
        process_document_file(bad_img)

    empty_file = tmp_path / "empty.csv"
    empty_file.write_bytes(b"")
    with pytest.raises(DocumentProcessingError):
        process_document_file(empty_file)


def test_no_hallucination_and_validation_rules():
    # Sparse text: missing fields must remain None
    sparse = extract_invoice_info("Thank you for your business.")
    assert sparse.invoice_number is None
    assert sparse.total is None
    assert sparse.supplier_name is None

    issues, status, needs_review = validate_invoice(sparse)
    assert status == "invalid"
    assert needs_review is True
    codes = {i.code for i in issues}
    assert "MISSING_FIELD" in codes

    # Math mismatch
    bad_math = ExtractedInvoiceSchema(
        invoice_number="INV-ERR-1",
        invoice_date="2026-06-01",
        supplier_name="Test Supplier",
        subtotal=100.0,
        tax=10.0,
        total=125.0,  # should be 110.0
        currency="USD",
        line_items=[LineItemSchema(description="Item A", quantity=2, unit_price=40.0, amount=80.0)],
    )
    issues2, status2, _ = validate_invoice(bad_math)
    codes2 = {i.code for i in issues2}
    assert status2 == "invalid"
    assert "TOTAL_MATH_MISMATCH" in codes2
    assert "SUBTOTAL_LINE_ITEMS_MISMATCH" in codes2


def test_api_upload_search_correction_reprocess_and_cross_verify(tmp_path: Path):
    client = TestClient(app)

    # Create a PDF and a matching XLSX with a deliberate total discrepancy for cross-verification
    pdf_path = _make_digital_pdf(
        tmp_path / "inv_777.pdf",
        [
            [
                "Supplier: Global Tech Corp",
                "Invoice Number: INV-777",
                "Invoice Date: 2026-07-10",
                "Bill To: Alpha Enterprises",
                "Subtotal: $1000.00",
                "Tax: $100.00",
                "Total: $1100.00",
            ]
        ],
    )
    xlsx_path = tmp_path / "inv_777_ledger.xlsx"
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.append(["Field", "Value"])
    ws.append(["Invoice Number", "INV-777"])
    ws.append(["Invoice Date", "2026-07-10"])
    ws.append(["Supplier", "Global Tech Corp"])
    ws.append(["Subtotal", 1000.00])
    ws.append(["Tax", 100.00])
    ws.append(["Total", 1150.00])  # discrepancy vs PDF 1100.00
    wb.save(xlsx_path)

    bad_pdf = tmp_path / "broken.pdf"
    bad_pdf.write_bytes(b"broken pdf")

    with (
        open(pdf_path, "rb") as f1,
        open(xlsx_path, "rb") as f2,
        open(bad_pdf, "rb") as f3,
    ):
        resp = client.post(
            "/api/documents/upload",
            files=[
                ("files", ("inv_777.pdf", f1, "application/pdf")),
                (
                    "files",
                    (
                        "inv_777_ledger.xlsx",
                        f2,
                        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    ),
                ),
                ("files", ("broken.pdf", f3, "application/pdf")),
            ],
        )
    assert resp.status_code == 202
    uploaded = resp.json()["documents"]
    assert len(uploaded) == 3

    # Wait briefly for background worker pool to complete
    for _ in range(40):
        docs = client.get("/api/documents").json()
        if all(d["status"] in {"completed", "failed"} for d in docs):
            break
        time.sleep(0.15)

    docs = client.get("/api/documents").json()
    by_name = {d["filename"]: d for d in docs}
    assert by_name["inv_777.pdf"]["status"] == "completed"
    assert by_name["inv_777_ledger.xlsx"]["status"] == "completed"
    assert by_name["broken.pdf"]["status"] == "failed"

    # Cross-verification should detect PDF vs Excel total mismatch (1100 vs 1150)
    cv = client.get("/api/cross-verify").json()
    assert cv["discrepancy_count"] >= 1
    assert any(
        d["comparison_type"] == "pdf-excel" and d["field"] == "total"
        for d in cv["discrepancies"]
    )

    # Keyword & semantic search
    kw = client.get("/api/documents/search", params={"q": "Global Tech", "mode": "keyword"}).json()
    assert kw["total"] >= 1
    sem = client.get("/api/documents/search", params={"q": "Global Tech", "mode": "semantic"}).json()
    assert sem["total"] >= 1

    # Manual correction on ledger xlsx (fix total to 1100.0)
    xlsx_id = by_name["inv_777_ledger.xlsx"]["id"]
    patch_resp = client.patch(
        f"/api/documents/{xlsx_id}/corrections",
        json={"total": 1100.0, "reviewer_note": "Aligned with PDF invoice"},
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["total"] == 1100.0

    # Reprocess failed job endpoint
    reproc = client.post("/api/documents/reprocess-failed").json()
    assert reproc["requeued_count"] == 1
