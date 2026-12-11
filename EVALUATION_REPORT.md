# Evaluation Report — PaperPulse

Measured on the expanded multi-format labeled dataset (`backend/evaluate.py`), including scanned PDFs, blurry JPEG, multi-page TIFF, legacy `.xls`, semicolon CSV, varied date formats, and intentionally corrupted/empty files.

Rerun on 2026-12-11 after extraction grounding updates. Timings are local sequential measurements from parsing through deterministic extraction and validation; they exclude upload/network/database queue delay and live LLM calls.

Rerun on 2026-12-11 in the repository's Python 3.14 virtual environment. Timings are local sequential measurements from parsing through deterministic extraction and validation; they exclude upload/network/database queue delay and live LLM calls.

## Summary Metrics (Valid vs. Intentionally Corrupted Files Separated)

| Metric | Measured Value |
|---|---|
| Total Documents Evaluated | 15 (12 valid, 3 intentionally corrupted/empty) |
| **Valid-File Success Rate** | **100.0% (12/12)** |
| **Corrupted/Empty Graceful Catch Rate** | **100.0% (3/3)** |
| Observed processing failure rate (all files) | 20.0% (3/15; all intentionally invalid) |
| Unexpected processing failures (valid fixtures) | 0/12 (0.0%) |
| Observed processing failure rate (all files) | 20.0% (3/15; all were expected invalid fixtures) |
| Unexpected processing failures (valid fixtures) | 0/12 (0.0%) |
| Overall Field-Level Extraction Accuracy | 87.5% (84/96 fields) |
| Document-Level Exact Match Accuracy | 75.0% (9/12 docs) |
| Average Processing Time | 908.64 ms |
| P95 Processing Time | 2806.60 ms |

## Field-Level Accuracy Breakdown

| Field | Accuracy |
|---|---|
| `invoice_number` | 91.67% (11/12) |
| `invoice_date` | 91.67% (11/12) |
| `supplier_name` | 83.33% (10/12) |
| `customer_name` | 75.0% (9/12) |
| `subtotal` | 75.0% (9/12) |
| `tax` | 100.0% (12/12) |
| `total` | 91.67% (11/12) |
| `currency` | 91.67% (11/12) |

## Average Processing Latency by Format / Variant

| Variant | Avg Latency (ms) |
|---|---|
| `digital` | 26.73 ms |
| `digital_datefmt` | 15.12 ms |
| `scanned` | 3653.55 ms |
| `clean_img` | 2041.68 ms |
| `blurry_jpg` | 1577.05 ms |
| `multipage_tiff` | 2455.49 ms |
| `multisheet` | 24.65 ms |
| `legacy_xls` | 31.71 ms |
| `comma_csv` | 12.95 ms |
| `semicolon_csv` | 8.49 ms |

## Audit notes

The benchmark contains synthetic fixtures only. The 20% total file failure rate is expected rejection of the three corrupt/empty inputs, not an observed production outage rate. OCR measurements vary by machine and scan quality. The separate [QA gap analysis](docs/QA_GAP_ANALYSIS.md) records scope, limitations, and outstanding scale/security work.

## Task 7 verification

- `python -m pytest tests -q`: **14 passed**. Coverage includes PDF/OCR/images, XLS/XLSX/CSV, DOCX/TXT, extraction and grounding, validation, API upload/search/correction/reprocessing/cross-verification, job recovery, owner isolation, and Supabase Auth verification/rejection.
- `npm run build`: **successful**; all five application routes generated with Next.js 15.5.29.
- The initial root-level test launch exposed a working-directory-dependent SQLite path. `backend/tests/test_docintel.py` now resolves its isolated database under the backend directory. Run pytest from `backend/` as documented.
- OCR dominates latency. Results vary by CPU, image quality, dimensions, and dependencies. No live LLM, deployed browser flow, production secrets/CORS setup, adversarial upload testing, or throughput/load test was performed.
- Workers and semantic indexing remain process-local, so multi-replica job coordination and horizontal scalability are not established. The 20% all-file failure rate consists entirely of deliberately corrupt/empty fixtures; valid fixture failures were 0/12.
