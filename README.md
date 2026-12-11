# PaperPulse

![PaperPulse app icon](assets/PaperPulse_app_Icon.png)

### Every document in view. Every number accountable.

PaperPulse turns business documents into reviewable, searchable financial data. Upload invoices, receipts, and supporting files; extract fields with OCR and optional AI; check amounts and duplicates; then review or correct the results in one workspace.

## What it does

- **Ingests mixed document batches:** PDF, JPG/JPEG, PNG, TIFF, XLSX, XLS, CSV, DOCX, and TXT.
- **Reads scans and digital files:** PDF text is extracted directly where possible, with OCR fallback for scanned pages. Images are preprocessed to improve OCR. Spreadsheets support multiple sheets and CSV delimiter/encoding variations.
- **Extracts structured invoice data:** invoice number/date, supplier/customer, subtotal, tax, total, currency, line items, and confidence indicators.
- **Keeps uncertainty visible:** missing or ambiguous values remain empty, and low-confidence or inconsistent results can be routed for manual review.
- **Validates financial data:** required fields, date/amount formats, line-item math, subtotal/tax/total relationships, duplicates, and OCR confidence.
- **Searches and compares:** keyword and semantic search, PDF-to-PDF and PDF-to-spreadsheet comparisons, status tracking, and owner-scoped dashboard analytics.
- **Supports review workflows:** inspect page text, correct extracted values, reprocess failed documents, and delete uploaded files.

## Product map

| Workspace | Purpose |
|---|---|
| Dashboard | Upload history, processing metrics, status filters, search, and document actions |
| Batch Upload | Select and submit multiple documents |
| Document Inspector | Select a document and inspect extracted data, validation, and page text |
| Cross-verification | Review comparisons and discrepancies among completed documents |
| Semantic Search | Search indexed documents by meaning |

The navigation collapses behind a mobile-friendly menu toggle on narrow screens and remains persistent in the desktop sidebar.
Sidebar navigation uses a slim active rail, clear icon states, and restrained hover motion; the same active and hover feedback carries into the compact mobile navigation.
The dashboard search/filter toolbar and document table use palette-matched translucent surfaces, soft elevation, and restrained hover/entrance transitions. Table rows expose a subtle active rail, and reduced-motion preferences are respected.
Dashboard summary cards use a compact responsive Inter hierarchy, uppercase micro-labels, and lightweight elevation. File-type chips filter the document list, and recent uploads link directly to document review with compact uppercase processing-state pills. Long filenames truncate cleanly; both cards support narrow screens and light/dark themes.

### Visual theme

PaperPulse supports persistent light and dark themes through the compact animated header switch. Light mode uses cyan (`#38BDF8`), pale cyan (`#A5F3FC`), slate (`#F8FAFC`), and deep-blue text (`#111827`). Dark mode uses charcoal (`#181818`), translucent off-white glass surfaces (`#F8F8F8` at low opacity), and neutral gray accents (`#888888`, `#C8C8C8`, `#A8A8A8`). Dark panels use backdrop blur; reduced-motion preferences are respected.

### Typography

The interface uses **Inter** for headings, body copy, and controls, with **JetBrains Mono** reserved for code and technical values. This restrained pairing suits a dense document-review dashboard. Next.js loads both fonts with `display: swap`, backed by system fallbacks. Fluid `clamp()` tokens (`--type-h1` through `--type-h6`, `--type-body`, and `--type-caption`) keep titles, KPI values, and labels balanced across screen sizes.

## How it is built

```text
Next.js workspace
       | REST / multipart upload
FastAPI API + owner-scoped queries
       | metadata and extracted results
SQLAlchemy / SQLite (local) or PostgreSQL
       |
Bounded in-process worker pool
  -> PDF/text/spreadsheet parsers and OCR
  -> optional Gemini/OpenAI extraction with schema and grounding checks
  -> local deterministic fallback
  -> validation, history, and semantic indexing
```

The implementation favors a small, understandable application architecture. Redis and pgvector appear in the Docker Compose environment but are not currently used by the worker queue or search index. The worker pool and vector index are process-local and are not suitable for coordinating multiple API replicas without additional infrastructure.

More detail: [Architecture and database schema](docs/ARCHITECTURE.md) · [AI prompt and disclosure](docs/AI_PROMPTS.md) · [Audit report](AUDIT_REPORT.md) · [QA gap analysis](docs/QA_GAP_ANALYSIS.md) · [Evaluation report](EVALUATION_REPORT.md).

## Run locally

Use two terminals from the repository root.

**1. Start the backend**

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

**2. Start the frontend**

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`. FastAPI's interactive API docs are at `http://localhost:8000/docs`. The frontend defaults to that API URL; set `NEXT_PUBLIC_API_URL` if your backend runs elsewhere. Development output uses `.next-dev`, while production builds use `.next`.

### Optional AI providers

Without provider credentials, PaperPulse uses local extraction. To enable an LLM, put settings in `backend/.env`:

```dotenv
LLM_PROVIDER=auto
GEMINI_API_KEY=your-key
# OPENAI_API_KEY=your-key
```

`auto` prefers Gemini when configured and can use OpenAI when available. Provider output is schema-checked and grounded against document text; provider failure falls back to local extraction. Live provider performance depends on the configured account, network, and model.

### Docker Compose

```bash
docker compose up --build
```

Compose starts the frontend, API, PostgreSQL, and Redis services. The application currently uses its configured SQL database, but Redis is not yet a job broker and the semantic index remains local to the API process.

## API quick reference

| Method | Path | Use |
|---|---|---|
| `GET` | `/api/health` | Service health |
| `GET` | `/api/stats` | User-scoped dashboard analytics |
| `POST` | `/api/documents/upload` | Upload multiple files |
| `GET` | `/api/documents` | List and filter documents |
| `GET` | `/api/documents/{id}` | Extracted values, page text, validation, and history |
| `GET` | `/api/documents/{id}/status` | Processing status |
| `GET` | `/api/documents/search` | Keyword, semantic, or hybrid search |
| `PATCH` | `/api/documents/{id}/corrections` | Save reviewer corrections and revalidate |
| `POST` | `/api/documents/{id}/reprocess` | Reprocess a document |
| `POST` | `/api/documents/reprocess-failed` | Requeue failed documents |
| `DELETE` | `/api/documents/{id}` | Delete an owned document |
| `GET` | `/api/cross-verify` | Compare completed documents sharing an invoice number |

## Data quality and access

Uploads are streamed and checked against extension, MIME, and configured size limits. Processing errors are recorded against the document. Extracted values are not automatically equivalent to approved values: validation issues and uncertain OCR/extraction should be reviewed.

In development, the API uses a local owner. Production mode requires configured bearer tokens mapped to stable user IDs (`USER_TOKENS`) and fails closed when authentication is missing. Document listing, search, details, correction, reprocessing, deletion, analytics, duplicate checks, and comparisons are owner-scoped. Configure production secrets, CORS, database backups, and file storage before exposing the service.

## Tests and measured evaluation

```powershell
cd backend
python -m pytest tests -q
python evaluate.py
```

The suite covers parsers/OCR, extraction and grounding, validation, API operations, search, cross-verification, and ownership. The included evaluation creates a small synthetic labeled set. Its measured results and limitations are recorded in [EVALUATION_REPORT.md](EVALUATION_REPORT.md); do not interpret fixture metrics as a production accuracy guarantee.

## Current limitations

- Invoice boundaries inside one multi-invoice PDF are not yet split into independent invoice records; document-level extraction is used.
- A 1,000-page PDF is processed in page batches, but extracted page text is retained, so memory/storage still scale with document content.
- Background jobs are process-local and do not coordinate across multiple API instances.
- Semantic vectors are ranked in a process-local index rather than a distributed vector database.
- External LLM calls and interactive browser/device coverage require separate environment-specific verification.
- A recorded product walkthrough is not included; record one separately if required for submission.
