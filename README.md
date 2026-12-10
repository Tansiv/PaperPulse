# DocIntel AI — AI-Powered Document Intelligence System

An end-to-end document intelligence platform that ingests multi-format financial documents (**PDF, JPG, PNG, TIFF, XLSX, XLS, CSV**), extracts text via digital parsing and OCR, structures invoice data with anti-hallucination guarantees, validates financial math and duplicates, performs **PDF-PDF and PDF-Excel cross-verification**, and provides keyword + semantic search through a FastAPI backend and Next.js web interface.

---

## Features & Capabilities

- **Multi-Format Document Processing (`backend/app/services/document_processor.py`)**
  - **Digital & Scanned PDFs**: Memory-bounded batched page processing (`PDF_PAGE_BATCH_SIZE=25`) designed for large 1000-page PDFs, with automatic per-page digital text vs. OCR fallback (`PyMuPDF`).
  - **Images (JPG, PNG, Multi-frame TIFF)**: OpenCV preprocessing (upscaling, denoising, CLAHE contrast enhancement) + `RapidOCR` (ONNXRuntime, zero external Tesseract binary required).
  - **Spreadsheets (XLSX, XLS, CSV)**: Multi-sheet parsing via `pandas`, `openpyxl`, and `xlrd` with encoding fallback and delimiter sniffing.
  - **Resilience**: Graceful handling of corrupted, empty, encrypted, or unsupported files without crashing batch uploads.
- **AI Information Extraction (`backend/app/services/extractor.py`)**
  - Extracts `invoice_number`, `invoice_date`, `supplier_name`, `customer_name`, `subtotal`, `tax`, `total`, `currency`, and `line_items`.
  - Supports **OpenAI** and **Google Gemini** APIs (`LLM_PROVIDER=auto|openai|gemini|none`) with a built-in deterministic + structured spreadsheet extractor fallback.
  - Strict anti-hallucination policy: missing or uncertain fields are returned as `null`.
- **Data Validation & Cross-Verification (`backend/app/services/validator.py`)**
  - Detects missing required fields, negative/invalid amounts, invalid dates, line-item math mismatches (`qty * unit_price != amount`), `sum(line_items) != subtotal`, `subtotal + tax != total`, and duplicate invoices.
  - **Cross-Verification (`/api/cross-verify`)**: Compares matched invoices across `PDF-PDF` and `PDF-Excel/CSV` documents to flag discrepancies.
- **Database, Background Jobs & Search (`backend/app/models.py`, `search.py`, `pipeline.py`)**
  - Stores document metadata, per-page text, structured JSON, validation errors, processing history, and 384-d L2-normalized semantic embeddings.
  - Supports `keyword`, `semantic`, and `hybrid` search modes with attribute filters.
  - Asynchronous background worker pool for OCR and AI extraction, plus manual corrections (`PATCH /api/documents/{id}/corrections`) and failed-job reprocessing (`POST /api/documents/{id}/reprocess`).
- **Next.js Frontend (`frontend/src/app/page.tsx`)**
  - Multi-file drag & drop upload, live polling progress, KPI metrics, search/filter bar, inline manual correction & re-validation, validation error inspector, raw text viewer, audit history, and cross-verification modal.

---

## Quick Start (Local Development)

### 1. Backend (FastAPI)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\activate      # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

> To enable LLM extraction, set `OPENAI_API_KEY` or `GEMINI_API_KEY` in `backend/.env`. Without an API key, the system runs 100% locally using the deterministic & structured spreadsheet extractors.

### 2. Frontend (Next.js)

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000` in your browser. Backend API docs are available at `http://localhost:8000/docs`.

### 3. Docker Compose (PostgreSQL + pgvector + Redis + Backend + Frontend)

```bash
docker compose up --build
```

---

## Running Tests & Evaluation

### Automated Tests (`pytest`)
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```

### Labeled Dataset Evaluation
```powershell
cd backend
.\.venv\Scripts\python.exe evaluate.py
```
Outputs real measured metrics to `EVALUATION_REPORT.md`.

---

## Security & Scalability Notes

- **Security**: Filenames are sanitized and stored with UUID prefixes to prevent path traversal; file sizes are bounded (`MAX_FILE_SIZE_MB`); optional `X-API-Key` header authentication (`API_KEY` env var); SQLAlchemy parameterized queries prevent SQL injection.
- **Scalability**: Bounded thread-pool workers (`MAX_WORKERS`) and batched PDF page iteration (`PDF_PAGE_BATCH_SIZE`) keep memory flat on 1000-page PDFs; `docker-compose.yml` provides PostgreSQL + pgvector and Redis for horizontal scaling.

---

## Documentation

- [Architecture & Database Schema](docs/ARCHITECTURE.md)
- [AI Prompts & Disclosure](docs/AI_PROMPTS.md)
- [Evaluation Report](EVALUATION_REPORT.md)
