# Architecture & Database Schema — DocIntel AI

## System Architecture

```mermaid
flowchart LR
    U["Next.js Web UI"] -->|Multipart Upload / REST| API["FastAPI REST API"]
    API -->|Store Raw File| FS["Object / File Storage"]
    API -->|Persist Metadata & Queue| DB["SQLite / PostgreSQL"]
    API -->|Enqueue Job| WQ["Background Worker Pool / Redis+Queue"]

    WQ --> P["Document Processor"]
    P -->|Digital PDF| PYM["PyMuPDF (Batched Pages)"]
    P -->|Scanned PDF / JPG / PNG / TIFF| OCR["OpenCV Preprocess + RapidOCR"]
    P -->|XLSX / XLS / CSV| XLS["Pandas + OpenPyXL + XLRD"]

    PYM --> EXT["AI Extractor (OpenAI / Gemini / Deterministic)"]
    OCR --> EXT
    XLS --> EXT

    EXT --> VAL["Validation & Cross-Verification Engine"]
    VAL --> EMB["Semantic Vector Index (384-d Embeddings)"]
    EMB --> DB
```

### Key Design Decisions
1. **Batched PDF Processing (`PDF_PAGE_BATCH_SIZE = 25`)**: Large 1000-page PDFs are iterated in bounded page batches with automatic per-page digital-vs-OCR routing (`PDF_TEXT_THRESHOLD = 30` chars), preventing memory spikes.
2. **Self-Contained OCR (`RapidOCR` + `OpenCV`)**: Uses ONNXRuntime-based OCR with CLAHE contrast enhancement, denoising, and upscaling — no external Tesseract/Poppler system binaries required, while still handling poor-quality scans and multi-frame TIFFs.
3. **Zero-Hallucination Extraction**: Both LLM prompts and the deterministic fallback return `null` for missing/uncertain fields rather than fabricating values.
4. **Cross-Verification Engine**: Groups processed documents by `invoice_number` to detect `PDF-PDF` and `PDF-Excel/CSV` discrepancies in totals, tax, dates, and supplier names.

---

## Database Schema

```mermaid
erDiagram
    DOCUMENTS ||--o{ DOCUMENT_PAGES : has
    DOCUMENTS ||--o{ VALIDATION_ERRORS : has
    DOCUMENTS ||--o{ PROCESSING_HISTORY : logs
    DOCUMENTS ||--o| DOCUMENT_EMBEDDINGS : indexed_by

    DOCUMENTS {
        string id PK
        string batch_id
        string filename
        string file_type
        int file_size
        string sha256
        int page_count
        string status
        string validation_status
        bool needs_review
        int processing_time_ms
        text extracted_text
        json structured_data
        string invoice_number
        string invoice_date
        string supplier_name
        string customer_name
        float subtotal
        float tax
        float total
        string currency
    }

    DOCUMENT_PAGES {
        int id PK
        string document_id FK
        int page_number
        string extraction_method
        text text_content
        float ocr_confidence
    }

    VALIDATION_ERRORS {
        int id PK
        string document_id FK
        string code
        string severity
        string field
        text message
        json expected
        json actual
    }

    PROCESSING_HISTORY {
        int id PK
        string document_id FK
        string stage
        string status
        text message
        json details
    }

    DOCUMENT_EMBEDDINGS {
        int id PK
        string document_id FK
        string model_name
        int dimensions
        blob vector_blob
    }
```
