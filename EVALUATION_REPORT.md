# Evaluation Report — DocIntel AI

Measured on the labeled multi-format evaluation dataset (`backend/evaluate.py`).

## Summary Metrics

| Metric | Measured Value |
|---|---|
| Total Documents Evaluated | 14 (12 valid, 2 corrupted) |
| Document Success Rate | 85.71% (12/14) |
| Document Failure Rate | 14.29% (2/14, 100% of corrupted files caught gracefully) |
| Overall Field-Level Extraction Accuracy | 97.92% (94/96 fields) |
| Document-Level Exact Match Accuracy | 83.33% (10/12 docs) |
| Average Processing Time | 291.57 ms |
| P95 Processing Time | 1312.68 ms |

## Field-Level Accuracy Breakdown

| Field | Accuracy |
|---|---|
| `invoice_number` | 100.0% (12/12) |
| `invoice_date` | 100.0% (12/12) |
| `supplier_name` | 100.0% (12/12) |
| `customer_name` | 83.33% (10/12) |
| `subtotal` | 100.0% (12/12) |
| `tax` | 100.0% (12/12) |
| `total` | 100.0% (12/12) |
| `currency` | 100.0% (12/12) |

## Average Processing Latency by Format

| Format | Avg Latency (ms) |
|---|---|
| `PDF` | 10.9 ms |
| `PNG` | 1304.55 ms |
| `XLSX` | 14.6 ms |
| `CSV` | 8.99 ms |
