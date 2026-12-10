# Evaluation Report — DocIntel AI

Measured on the expanded multi-format labeled dataset (`backend/evaluate.py`), including scanned PDFs, blurry JPEG, multi-page TIFF, legacy `.xls`, semicolon CSV, varied date formats, and corrupted/empty files.

## Summary Metrics

| Metric | Measured Value |
|---|---|
| Total Documents Evaluated | 15 (12 valid, 3 corrupted/empty) |
| Document Success Rate | 80.0% (12/15) |
| Document Failure Rate | 20.0% (3/15, 3/3 corrupted/empty caught gracefully) |
| Overall Field-Level Extraction Accuracy | 84.38% (81/96 fields) |
| Document-Level Exact Match Accuracy | 66.67% (8/12 docs) |
| Average Processing Time | 1083.23 ms |
| P95 Processing Time | 3337.14 ms |

## Field-Level Accuracy Breakdown

| Field | Accuracy |
|---|---|
| `invoice_number` | 91.67% (11/12) |
| `invoice_date` | 91.67% (11/12) |
| `supplier_name` | 83.33% (10/12) |
| `customer_name` | 66.67% (8/12) |
| `subtotal` | 91.67% (11/12) |
| `tax` | 91.67% (11/12) |
| `total` | 83.33% (10/12) |
| `currency` | 75.0% (9/12) |

## Average Processing Latency by Format / Variant

| Variant | Avg Latency (ms) |
|---|---|
| `digital` | 17.38 ms |
| `digital_datefmt` | 11.21 ms |
| `scanned` | 4029.95 ms |
| `clean_img` | 2728.44 ms |
| `blurry_jpg` | 2012.6 ms |
| `multipage_tiff` | 3276.16 ms |
| `multisheet` | 23.23 ms |
| `legacy_xls` | 23.53 ms |
| `comma_csv` | 10.66 ms |
| `semicolon_csv` | 8.65 ms |
