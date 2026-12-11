# Evaluation Report â€” PaperPulse

Measured on the expanded multi-format labeled dataset (`backend/evaluate.py`), including scanned PDFs, blurry JPEG, multi-page TIFF, legacy `.xls`, semicolon CSV, varied date formats, and intentionally corrupted/empty files.

Rerun on 2026-12-12 using the repository Python 3.14 environment. Processing timings are local sequential parser + deterministic extraction + validation; they exclude upload/network/database queue delay and live Gemini calls. OCR timings are machine- and scan-dependent.

## Summary Metrics (Valid vs. Intentionally Corrupted Files Separated)

| Metric | Measured Value |
|---|---|
| Total Documents Evaluated | 15 (12 valid, 3 intentionally corrupted/empty) |
| **Valid-File Success Rate** | **100.0% (12/12)** |
| **Corrupted/Empty Graceful Catch Rate** | **100.0% (3/3)** |
| Observed file failure rate | 20.0% (3/15; all intentionally invalid fixtures) |
| Unexpected failures on valid fixtures | 0.0% (0/12) |
| Overall Field-Level Extraction Accuracy | 87.5% (84/96 fields) |
| Document-Level Exact Match Accuracy | 75.0% (9/12 docs) |
| Average Processing Time | 1222.96 ms |
| P95 Processing Time | 3594.2 ms |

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
| `digital` | 26.79 ms |
| `digital_datefmt` | 15.72 ms |
| `scanned` | 4047.53 ms |
| `clean_img` | 3467.5 ms |
| `blurry_jpg` | 2771.2 ms |
| `multipage_tiff` | 3594.2 ms |
| `multisheet` | 71.79 ms |
| `legacy_xls` | 69.44 ms |
| `comma_csv` | 31.2 ms |
| `semicolon_csv` | 11.95 ms |

## Current Verification Run

- `python -m pytest tests -q` from `backend/`: **15 passed**, including a mocked Gemini review request that checks structured output and API-key header handling; 3 dependency warnings (Starlette/httpx deprecation, PyMuPDF import deprecation, and xlrd pandas engine deprecation). Latest run: 27.81 seconds.
- `npm run build` from `frontend/`: **passed**, all five application routes generated with Next.js 15.5.29.
- `python evaluate.py` from `backend/`: completed on 15 generated labeled fixtures with the metrics above.

## Interpretation and Limits

The evaluation corpus is small and synthetic, not a representative company dataset. The 20% aggregate failure rate is deliberate rejection of three corrupted/empty fixtures; it is not a production outage rate. Valid fixture processing succeeded for 12/12 cases, but this does not establish production extraction accuracy. A 1,000-page PDF, sustained throughput, concurrent workload, or deployment-scale latency was not tested. The benchmark used deterministic extraction, not a live Gemini API call. The Gemini review test is mocked and does not verify the configured API key, consume provider quota, or measure live-model quality. The related [QA gap analysis](docs/QA_GAP_ANALYSIS.md) lists reliability and security work that remains.
