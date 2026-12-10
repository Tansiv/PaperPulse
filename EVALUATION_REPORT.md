# Evaluation Report — DocIntel AI

Measured on the expanded multi-format labeled dataset (`backend/evaluate.py`), including scanned PDFs, blurry JPEG, multi-page TIFF, legacy `.xls`, semicolon CSV, varied date formats, and intentionally corrupted/empty files.

## Summary Metrics (Valid vs. Intentionally Corrupted Files Separated)

| Metric | Measured Value |
|---|---|
| Total Documents Evaluated | 15 (12 valid, 3 intentionally corrupted/empty) |
| **Valid-File Success Rate** | **100.0% (12/12)** |
| **Corrupted/Empty Graceful Catch Rate** | **100.0% (3/3)** |
| Overall Field-Level Extraction Accuracy | 90.62% (87/96 fields) |
| Document-Level Exact Match Accuracy | 83.33% (10/12 docs) |
| Average Processing Time | 863.13 ms |
| P95 Processing Time | 2686.3 ms |

## Field-Level Accuracy Breakdown

| Field | Accuracy |
|---|---|
| `invoice_number` | 91.67% (11/12) |
| `invoice_date` | 91.67% (11/12) |
| `supplier_name` | 91.67% (11/12) |
| `customer_name` | 91.67% (11/12) |
| `subtotal` | 91.67% (11/12) |
| `tax` | 91.67% (11/12) |
| `total` | 83.33% (10/12) |
| `currency` | 91.67% (11/12) |

## Average Processing Latency by Format / Variant

| Variant | Avg Latency (ms) |
|---|---|
| `digital` | 17.67 ms |
| `digital_datefmt` | 10.1 ms |
| `scanned` | 3118.78 ms |
| `clean_img` | 2265.84 ms |
| `blurry_jpg` | 1618.2 ms |
| `multipage_tiff` | 2686.3 ms |
| `multisheet` | 13.95 ms |
| `legacy_xls` | 22.62 ms |
| `comma_csv` | 4.91 ms |
| `semicolon_csv` | 3.45 ms |
