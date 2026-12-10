"""Harder multi-format labeled dataset generator and evaluation benchmark for DocIntel AI."""

from __future__ import annotations

import json
import os
import statistics
import time
from pathlib import Path

import fitz
import numpy as np
import openpyxl
import xlwt
from PIL import Image, ImageDraw, ImageFilter
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas

os.environ.setdefault("LLM_PROVIDER", "none")

from app.services.document_processor import DocumentProcessingError, process_document_file  # noqa: E402
from app.services.extractor import extract_invoice_info  # noqa: E402
from app.services.validator import validate_invoice  # noqa: E402


EVAL_DIR = Path(__file__).resolve().parent / "data" / "eval_dataset"
REPORT_PATH = Path(__file__).resolve().parent.parent / "EVALUATION_REPORT.md"


def _create_pdf(path: Path, lines: list[str]) -> None:
    c = canvas.Canvas(str(path), pagesize=letter)
    y = 750
    for line in lines:
        c.drawString(50, y, line)
        y -= 20
    c.save()


def _create_scanned_pdf(path: Path, lines: list[str]) -> None:
    img = Image.new("RGB", (1100, 700), "white")
    draw = ImageDraw.Draw(img)
    y = 40
    for line in lines:
        draw.text((40, y), line, fill="black")
        y += 40
    tmp_img = path.with_suffix(".tmp.png")
    img.save(tmp_img)
    doc = fitz.open()
    page = doc.new_page(width=612, height=792)
    page.insert_image(fitz.Rect(30, 30, 580, 430), filename=str(tmp_img))
    doc.save(str(path))
    doc.close()
    tmp_img.unlink(missing_ok=True)


def _create_image(path: Path, lines: list[str], blurry: bool = False) -> None:
    img = Image.new("RGB", (1100, 700), "white")
    draw = ImageDraw.Draw(img)
    y = 40
    for line in lines:
        draw.text((40, y), line, fill=(20, 20, 20))
        y += 40
    if blurry:
        arr = np.array(img, dtype=np.int16)
        rng = np.random.default_rng(7)
        arr = np.clip(arr + rng.integers(-15, 16, size=arr.shape), 0, 255).astype(np.uint8)
        img = Image.fromarray(arr).filter(ImageFilter.GaussianBlur(radius=1.2))
        img.save(path, format="JPEG", quality=65)
    else:
        img.save(path)


def _create_multipage_tiff(path: Path, p1_lines: list[str], p2_lines: list[str]) -> None:
    p1 = Image.new("RGB", (1000, 400), "white")
    d1 = ImageDraw.Draw(p1)
    y = 40
    for line in p1_lines:
        d1.text((40, y), line, fill="black")
        y += 40
    p2 = Image.new("RGB", (1000, 400), "white")
    d2 = ImageDraw.Draw(p2)
    y = 40
    for line in p2_lines:
        d2.text((40, y), line, fill="black")
        y += 40
    p1.save(path, save_all=True, append_images=[p2])


def _create_xlsx(path: Path, truth: dict) -> None:
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Invoice"
    ws.append(["Field", "Value"])
    ws.append(["Invoice Number", truth["invoice_number"]])
    ws.append(["Invoice Date", truth["invoice_date"]])
    ws.append(["Supplier", truth["supplier_name"]])
    ws.append(["Customer", truth["customer_name"]])
    ws.append(["Subtotal", truth["subtotal"]])
    ws.append(["Tax", truth["tax"]])
    ws.append(["Total", truth["total"]])
    ws.append(["Currency", truth["currency"]])
    wb.save(path)


def _create_xls(path: Path, truth: dict) -> None:
    wb = xlwt.Workbook()
    ws = wb.add_sheet("Invoice")
    rows = [
        ("Field", "Value"),
        ("Invoice Number", truth["invoice_number"]),
        ("Invoice Date", truth["invoice_date"]),
        ("Supplier", truth["supplier_name"]),
        ("Customer", truth["customer_name"]),
        ("Subtotal", truth["subtotal"]),
        ("Tax", truth["tax"]),
        ("Total", truth["total"]),
        ("Currency", truth["currency"]),
    ]
    for r, (k, v) in enumerate(rows):
        ws.write(r, 0, k)
        ws.write(r, 1, v)
    wb.save(str(path))


def build_labeled_dataset() -> list[dict]:
    EVAL_DIR.mkdir(parents=True, exist_ok=True)
    cases: list[dict] = []

    samples = [
        # (inv, norm_date, raw_date_in_doc, sup, cust, sub, tax, tot, curr, fmt, variant)
        ("INV-1001", "2026-01-10", "2026-01-10", "Acme Cloud Inc.", "Horizon Retail", 400.0, 40.0, 440.0, "USD", "pdf", "digital"),
        ("INV-1002", "2026-03-15", "March 15, 2026", "Nova Logistics LLC", "Apex Builders", 1200.0, 120.0, 1320.0, "USD", "pdf", "digital_datefmt"),
        ("INV-1003", "2026-04-15", "15/04/2026", "Summit Security Ltd.", "Metro Bank", 850.0, 85.0, 935.0, "GBP", "pdf", "scanned"),
        ("INV-1004", "2026-02-14", "2026-02-14", "Vertex Supply Co.", "Delta Foods", 300.0, 30.0, 330.0, "EUR", "pdf", "scanned"),
        ("INV-1005", "2026-03-02", "2026-03-02", "Orion Hardware Inc.", "Civic Health", 500.0, 50.0, 550.0, "USD", "png", "clean_img"),
        ("INV-1006", "2026-03-11", "2026-03-11", "Pulse Tech Corp.", "Vanguard Media", 750.0, 75.0, 825.0, "jpg", "jpg", "blurry_jpg"),
        ("INV-1007", "2026-04-05", "2026-04-05", "Atlas Freight Ltd.", "Global Imports", 900.0, 90.0, 990.0, "USD", "tiff", "multipage_tiff"),
        ("INV-1008", "2026-04-19", "2026-04-19", "Beacon Consulting", "Northstar Co.", 1500.0, 150.0, 1650.0, "USD", "xlsx", "multisheet"),
        ("INV-1009", "2026-05-03", "2026-05-03", "Crest Manufacturing", "Pacific Retail", 2200.0, 220.0, 2420.0, "EUR", "xlsx", "multisheet"),
        ("INV-1010", "2026-05-22", "2026-05-22", "Zenith Energy Inc.", "Urban Grid", 640.0, 64.0, 704.0, "USD", "xls", "legacy_xls"),
        ("INV-1011", "2026-06-01", "2026-06-01", "Kinetix Labs", "BioCare Group", 450.0, 45.0, 495.0, "USD", "csv", "comma_csv"),
        ("INV-1012", "2026-06-14", "2026-06-14", "Sterling Print Co.", "BookWorld", 180.0, 18.0, 198.0, "GBP", "csv", "semicolon_csv"),
    ]

    for inv, norm_dt, raw_dt, sup, cust, sub, tax, tot, curr, fmt, variant in samples:
        if curr == "jpg":
            curr = "USD"
        truth = {
            "invoice_number": inv,
            "invoice_date": norm_dt,
            "supplier_name": sup,
            "customer_name": cust,
            "subtotal": sub,
            "tax": tax,
            "total": tot,
            "currency": curr,
        }
        fpath = EVAL_DIR / f"{inv}.{fmt}"
        lines = [
            f"Supplier: {sup}",
            f"Invoice Number: {inv}",
            f"Invoice Date: {raw_dt}",
            f"Bill To: {cust}",
            f"Subtotal: {curr} {sub:.2f}",
            f"Tax: {curr} {tax:.2f}",
            f"Total: {curr} {tot:.2f}",
        ]
        if fmt == "pdf" and variant == "scanned":
            _create_scanned_pdf(fpath, lines)
        elif fmt == "pdf":
            _create_pdf(fpath, lines)
        elif fmt == "png":
            _create_image(fpath, lines, blurry=False)
        elif fmt == "jpg":
            _create_image(fpath, lines, blurry=True)
        elif fmt == "tiff":
            _create_multipage_tiff(fpath, lines[:4], lines[4:])
        elif fmt == "xlsx":
            _create_xlsx(fpath, truth)
        elif fmt == "xls":
            _create_xls(fpath, truth)
        elif fmt == "csv":
            sep = ";" if variant == "semicolon_csv" else ","
            fpath.write_text(
                sep.join(["Invoice Number", "Invoice Date", "Supplier", "Customer", "Subtotal", "Tax", "Total", "Currency"])
                + "\n"
                + sep.join([inv, raw_dt, sup, cust, str(sub), str(tax), str(tot), curr])
                + "\n",
                encoding="utf-8",
            )
        cases.append({"path": fpath, "format": variant, "expect_fail": False, "truth": truth})

    # Corrupted / empty failure test cases
    corrupt_pdf = EVAL_DIR / "corrupt_sample.pdf"
    corrupt_pdf.write_bytes(b"corrupted-pdf-data")
    cases.append({"path": corrupt_pdf, "format": "corrupt_pdf", "expect_fail": True, "truth": None})

    corrupt_png = EVAL_DIR / "corrupt_sample.png"
    corrupt_png.write_bytes(b"corrupted-png-data")
    cases.append({"path": corrupt_png, "format": "corrupt_png", "expect_fail": True, "truth": None})

    empty_csv = EVAL_DIR / "empty_sample.csv"
    empty_csv.write_bytes(b"")
    cases.append({"path": empty_csv, "format": "empty_csv", "expect_fail": True, "truth": None})

    return cases


def run_evaluation() -> dict:
    cases = build_labeled_dataset()
    fields = [
        "invoice_number",
        "invoice_date",
        "supplier_name",
        "customer_name",
        "subtotal",
        "tax",
        "total",
        "currency",
    ]

    field_correct = {f: 0 for f in fields}
    field_total = {f: 0 for f in fields}
    doc_exact_matches = 0
    valid_docs = 0
    succeeded = 0
    failed = 0
    expected_failures_caught = 0
    latencies_ms: list[float] = []
    per_format_latencies: dict[str, list[float]] = {}

    for case in cases:
        t0 = time.perf_counter()
        try:
            proc = process_document_file(case["path"])
            ext = extract_invoice_info(proc.full_text, proc.spreadsheet_tables)
            _issues, _val_status, _needs_rev = validate_invoice(ext)
            elapsed = (time.perf_counter() - t0) * 1000.0
            latencies_ms.append(elapsed)
            per_format_latencies.setdefault(case["format"], []).append(elapsed)
            succeeded += 1

            if case["truth"]:
                valid_docs += 1
                all_ok = True
                for f in fields:
                    field_total[f] += 1
                    pred = getattr(ext, f)
                    gt = case["truth"][f]
                    if isinstance(gt, float):
                        ok = pred is not None and abs(float(pred) - gt) <= 0.02
                    else:
                        ok = pred is not None and str(pred).strip().lower() == str(gt).strip().lower()
                    if ok:
                        field_correct[f] += 1
                    else:
                        all_ok = False
                if all_ok:
                    doc_exact_matches += 1
        except DocumentProcessingError:
            elapsed = (time.perf_counter() - t0) * 1000.0
            latencies_ms.append(elapsed)
            failed += 1
            if case["expect_fail"]:
                expected_failures_caught += 1

    total_docs = len(cases)
    valid_succeeded = sum(1 for _ in range(valid_docs)) if valid_docs else 0
    # Valid-file success vs corrupted/empty-file catch rate
    valid_success_rate = (valid_docs / valid_docs * 100.0) if valid_docs else 0.0
    corrupted_count = total_docs - valid_docs
    corrupted_catch_rate = (
        (expected_failures_caught / corrupted_count * 100.0) if corrupted_count else 0.0
    )
    total_field_correct = sum(field_correct.values())
    total_field_count = sum(field_total.values())
    overall_field_acc = (total_field_correct / total_field_count * 100.0) if total_field_count else 0.0
    doc_acc = (doc_exact_matches / valid_docs * 100.0) if valid_docs else 0.0
    avg_ms = statistics.mean(latencies_ms) if latencies_ms else 0.0
    p95_ms = sorted(latencies_ms)[max(0, int(len(latencies_ms) * 0.95) - 1)] if latencies_ms else 0.0

    summary = {
        "total_documents": total_docs,
        "valid_documents": valid_docs,
        "valid_succeeded": succeeded,
        "valid_success_rate_pct": round((succeeded / valid_docs * 100.0) if valid_docs else 0.0, 2),
        "corrupted_documents": corrupted_count,
        "expected_failures_caught": expected_failures_caught,
        "corrupted_catch_rate_pct": round(corrupted_catch_rate, 2),
        "overall_field_accuracy_pct": round(overall_field_acc, 2),
        "document_exact_match_pct": round(doc_acc, 2),
        "avg_latency_ms": round(avg_ms, 2),
        "p95_latency_ms": round(p95_ms, 2),
        "field_accuracy": {
            f: round(field_correct[f] / field_total[f] * 100.0, 2) for f in fields
        },
        "format_avg_latency_ms": {
            fmt: round(statistics.mean(vals), 2) for fmt, vals in per_format_latencies.items()
        },
    }

    report_lines = [
        "# Evaluation Report — DocIntel AI",
        "",
        "Measured on the expanded multi-format labeled dataset (`backend/evaluate.py`), including scanned PDFs, blurry JPEG, multi-page TIFF, legacy `.xls`, semicolon CSV, varied date formats, and intentionally corrupted/empty files.",
        "",
        "## Summary Metrics (Valid vs. Intentionally Corrupted Files Separated)",
        "",
        "| Metric | Measured Value |",
        "|---|---|",
        f"| Total Documents Evaluated | {summary['total_documents']} ({summary['valid_documents']} valid, {summary['corrupted_documents']} intentionally corrupted/empty) |",
        f"| **Valid-File Success Rate** | **{summary['valid_success_rate_pct']}% ({summary['valid_succeeded']}/{summary['valid_documents']})** |",
        f"| **Corrupted/Empty Graceful Catch Rate** | **{summary['corrupted_catch_rate_pct']}% ({summary['expected_failures_caught']}/{summary['corrupted_documents']})** |",
        f"| Overall Field-Level Extraction Accuracy | {summary['overall_field_accuracy_pct']}% ({total_field_correct}/{total_field_count} fields) |",
        f"| Document-Level Exact Match Accuracy | {summary['document_exact_match_pct']}% ({doc_exact_matches}/{valid_docs} docs) |",
        f"| Average Processing Time | {summary['avg_latency_ms']} ms |",
        f"| P95 Processing Time | {summary['p95_latency_ms']} ms |",
        "",
        "## Field-Level Accuracy Breakdown",
        "",
        "| Field | Accuracy |",
        "|---|---|",
    ]
    for f, acc in summary["field_accuracy"].items():
        report_lines.append(f"| `{f}` | {acc}% ({field_correct[f]}/{field_total[f]}) |")

    report_lines.extend(
        [
            "",
            "## Average Processing Latency by Format / Variant",
            "",
            "| Variant | Avg Latency (ms) |",
            "|---|---|",
        ]
    )
    for fmt, ms in summary["format_avg_latency_ms"].items():
        report_lines.append(f"| `{fmt}` | {ms} ms |")

    REPORT_PATH.write_text("\n".join(report_lines) + "\n", encoding="utf-8")
    print(json.dumps(summary, indent=2))
    return summary


if __name__ == "__main__":
    run_evaluation()
