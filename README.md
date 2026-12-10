# PaperPulse - AI-Powered Document Intelligence System

## Run locally

Start the API from `backend` and the web app from `frontend` in separate terminals:

```powershell
cd backend
.\myenv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000

cd frontend
npm run dev
```

Development uses `.next-dev`, while `npm run build` uses `.next`; the two modes can
therefore run or be verified without corrupting the active development server.

An end-to-end document intelligence platform that ingests multi-format financial documents (**PDF, JPG, PNG, TIFF, XLSX, XLS, CSV**), extracts text via digital parsing and OCR, structures invoice data with anti-hallucination guarantees, validates financial math and duplicates, performs **PDF-PDF and PDF-Excel cross-verification**, and provides keyword + semantic search through a FastAPI backend and Next.js web interface.

---

## Features & Capabilities

- **Multi-Format Document Processing (`backend/app/services/document_processor.py`)**
  - **Digital & Scanned PDFs**: Batched page rasterization (`PDF_PAGE_BATCH_SIZE=25`) with automatic per-page digital text vs. OCR fallback (`PyMuPDF`). Page text is retained for persistence, so total memory use still grows with document size.
  - **Images (JPG, PNG, Multi-frame TIFF)**: OpenCV preprocessing (bounded upscaling, skew detection/correction, denoising, sharpening, and CLAHE contrast enhancement) + `RapidOCR` (ONNXRuntime, zero external Tesseract binary required).
  - **Documents & spreadsheets**: DOCX paragraph/table extraction, TXT decoding with UTF-8/Windows-1252/Latin-1 fallback, and multi-sheet XLSX/XLS and CSV parsing with encoding fallback and delimiter sniffing.
  - **Resilience**: Graceful handling of corrupted, empty, encrypted, or unsupported files without crashing batch uploads.
- **AI Information Extraction (`backend/app/services/extractor.py`)**
  - Extracts `invoice_number`, `invoice_date`, `supplier_name`, `customer_name`, `subtotal`, `tax`, `total`, `currency`, and `line_items`.
  - Supports **Google Gemini** (preferred when `GEMINI_API_KEY` is configured) and OpenAI APIs (`LLM_PROVIDER=auto|openai|gemini|none`) with the Senior Financial Data Analyst prompt for every valid format, plus a grounded deterministic/structured fallback when the provider is unavailable.
  - Strict anti-hallucination policy: missing or uncertain fields are returned as `null`.
- **Data Validation & Cross-Verification (`backend/app/services/validator.py`)**
  - Detects missing required fields, negative/invalid amounts, invalid dates, line-item math mismatches (`qty * unit_price != amount`), `sum(line_items) != subtotal`, `subtotal + tax != total`, and duplicate invoices.
  - **Cross-Verification (`/api/cross-verify`)**: Compares matched invoices across `PDF-PDF` and `PDF-Excel/CSV` documents to flag discrepancies.
- **Database, Background Jobs & Search (`backend/app/models.py`, `search.py`, `pipeline.py`)**
  - Stores document metadata, per-page text, structured JSON, validation errors, processing history, and 384-d L2-normalized semantic embeddings.
  - Supports `keyword`, `semantic`, and `hybrid` search modes with attribute filters.
  - In-process asynchronous thread pool for OCR and AI extraction, plus manual corrections (`PATCH /api/documents/{id}/corrections`) and failed-job reprocessing (`POST /api/documents/{id}/reprocess`). Queued jobs are recovered at API startup; Redis is included in Compose but is not currently used as a job broker.
- **Next.js Frontend (`frontend/src/app/page.tsx`)**
  - Multi-file drag & drop upload, live polling progress, user-scoped file-type and success analytics, recent uploads, search/filter bar, inline manual correction & re-validation, validation error inspector, raw text viewer, audit history, and cross-verification modal.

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

### 3. Docker Compose (PostgreSQL + Redis + Backend + Frontend)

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
Regenerates `EVALUATION_REPORT.md` from a synthetic labeled fixture set. These measurements describe the generated fixtures and local run only; they do not establish production extraction accuracy or throughput.

### Production user identity

Set `ENVIRONMENT=production` and configure `USER_TOKENS` as a JSON object mapping unique bearer tokens to stable user IDs, for example `{"opaque-token-for-alice":"alice"}`. The frontend forwards a token stored in `sessionStorage` under `docintel_access_token`; connect that value to the deployment's login/identity provider. Production API requests fail closed without a valid bearer token. In development, requests use the isolated `local` owner automatically.

Every document list, search, detail/status, correction, reprocess, delete, analytics, duplicate check, and cross-verification query is scoped to that owner. Existing ownerless records are hidden in production; in development they are assigned to `local`. The database currently enforces tenant boundaries through the indexed `documents.owner_id` column and API query filters; PostgreSQL row-level security is not enabled.

Uploads are streamed to disk in 1 MiB chunks with a hard size cap, extension allowlisting, and MIME compatibility checks. A parse/corruption failure is recorded as a failed processing job, while unsupported extensions and mismatched MIME types receive a descriptive 4xx response.

---

## Security & Scalability Notes

- **Security**: Filenames are sanitized and stored with UUID prefixes to prevent path traversal; file sizes are bounded (`MAX_FILE_SIZE_MB`); optional `X-API-Key` header authentication (`API_KEY` env var); SQLAlchemy parameterized queries prevent SQL injection.
- **Scalability**: The in-process thread pool is bounded by `MAX_WORKERS`, and PDFs are rasterized and OCR-processed in page batches. Digital page text and all extracted page results are retained in memory and persisted in the database, so memory use is not flat for 1000-page PDFs. Compose provides PostgreSQL and Redis, but the application currently uses neither Redis as a queue nor pgvector for vector indexing; embeddings are stored as blobs and ranked in a process-local index.

### Runtime limitations

- The current worker pool is process-local. Startup recovery can resubmit queued jobs after a restart, but multiple API replicas do not share a durable queue or coordinate work. Redis is present in Compose but is not integrated.
- Semantic search loads candidate vectors into a process-local NumPy index. This is suitable for a small demo corpus, not a distributed or large-scale vector search deployment.
- Authentication is optional and uses one shared `X-API-Key`; configure `API_KEY` before exposing the service. No user or role authorization is implemented.
- The included evaluation fixtures are synthetic and generated by `backend/evaluate.py`. Treat resulting accuracy and latency as reproducible sample measurements, not a representative labeled production dataset.

---

## Documentation

- [Architecture & Database Schema](docs/ARCHITECTURE.md)
- [AI Prompts & Disclosure](docs/AI_PROMPTS.md)
- [Evaluation Report](EVALUATION_REPORT.md)


