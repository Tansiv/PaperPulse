# Evaluation Report — PaperPulse

Measured on the expanded multi-format labeled dataset (`backend/evaluate.py`), including scanned PDFs, blurry JPEG, multi-page TIFF, legacy `.xls`, semicolon CSV, varied date formats, and intentionally corrupted/empty files.

## Summary Metrics (Valid vs. Intentionally Corrupted Files Separated)

| Metric | Measured Value |
|---|---|
| Total Documents Evaluated | 15 (12 valid, 3 intentionally corrupted/empty) |
| **Valid-File Success Rate** | **100.0% (12/12)** |
| **Corrupted/Empty Graceful Catch Rate** | **100.0% (3/3)** |
| Overall Field-Level Extraction Accuracy | 87.5% (84/96 fields) |
| Document-Level Exact Match Accuracy | 75.0% (9/12 docs) |
| Average Processing Time | 1754.83 ms |
| P95 Processing Time | 5343.54 ms |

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
| `digital` | 57.18 ms |
| `digital_datefmt` | 23.9 ms |
| `scanned` | 6520.72 ms |
| `clean_img` | 4379.8 ms |
| `blurry_jpg` | 3040.21 ms |
| `multipage_tiff` | 5010.96 ms |
| `multisheet` | 140.45 ms |
| `legacy_xls` | 150.96 ms |
| `comma_csv` | 48.6 ms |
| `semicolon_csv` | 31.66 ms |

## Dataset and Method

The evaluation script generates a small labeled synthetic corpus spanning digital and scanned PDFs, a date-format variant, clean and blurry images, a multi-page TIFF, multi-sheet XLSX, legacy XLS, comma and semicolon CSV, plus corrupted and empty inputs. Extraction metrics cover eight invoice header fields; line-item accuracy is not included in the reported 84/96 denominator. Processing time is measured locally for parser, deterministic extraction, and validation, and excludes network/API/database queue latency and live Gemini requests.

## Verification Run

Verified locally on 2026-12-12:

- Backend: `backend/.venv-runtime/Scripts/python.exe -m pytest tests -q` — **15 passed**. Three upstream deprecation/future warnings were emitted (Starlette/httpx, PyMuPDF compatibility import, and pandas/xlrd).
- Frontend lint: `npm run lint` — **passed**, with no ESLint warnings or errors.
- Frontend production build: `npm run build` — **passed** on Next.js 15.5.29; all five application routes generated.
- Production dependency audit: `npm audit --omit=dev --audit-level=moderate` — **0 vulnerabilities**. The complete npm dependency tree reports moderate advisories in development dependencies; no forced major-version framework upgrade was applied.
- Synthetic benchmark: `backend/.venv-runtime/Scripts/python.exe evaluate.py` — **15 documents evaluated**; measured values are listed above.

## Interpretation and Limits

This small synthetic dataset is useful for regression checks, not a proxy for a company's incoming invoices or production accuracy. Its 20% overall failure rate is expected rejection of three intentionally corrupted/empty fixtures; all 12 valid fixtures succeeded and all three invalid files were caught. Benchmark timings vary by hardware and cache state; the scanned-image variants account for the largest latency. The benchmark uses deterministic extraction, not a live Gemini call. A 1,000-page workload, sustained concurrency, and hosted deployment latency were not measured. Gemini review tests use a mock and do not validate a live API key or provider quality. See [QA gap analysis](docs/QA_GAP_ANALYSIS.md) for known operational tradeoffs.
