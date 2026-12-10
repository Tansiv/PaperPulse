# Evaluation Report — DocIntel AI

Measured on the expanded multi-format labeled dataset (`backend/evaluate.py`), including scanned PDFs, blurry JPEG, multi-page TIFF, legacy `.xls`, semicolon CSV, varied date formats, and intentionally corrupted/empty files.

## Summary Metrics (Valid vs. Intentionally Corrupted Files Separated)

| Metric | Measured Value |
|---|---|
| Total Documents Evaluated | 15 (12 valid, 3 intentionally corrupted/empty) |
| **Valid-File Success Rate** | **100.0% (12/12)** |
| **Corrupted/Empty Graceful Catch Rate** | **100.0% (3/3)** |
| Overall Field-Level Extraction Accuracy | 87.5% (84/96 fields) |
| Document-Level Exact Match Accuracy | 75.0% (9/12 docs) |
| Average Processing Time | 939.83 ms |
| P95 Processing Time | 3034.22 ms |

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
| `digital` | 33.08 ms |
| `digital_datefmt` | 17.35 ms |
| `scanned` | 3755.73 ms |
| `clean_img` | 2125.3 ms |
| `blurry_jpg` | 1659.84 ms |
| `multipage_tiff` | 2474.2 ms |
| `multisheet` | 36.67 ms |
| `legacy_xls` | 41.74 ms |
| `comma_csv` | 22.39 ms |
| `semicolon_csv` | 11.03 ms |
