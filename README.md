<div align="center">
  <img src="assets/PaperPulse_app_Icon.png" alt="PaperPulse logo" width="144" />

  # PaperPulse

  **AI-assisted document processing, financial validation, and review.**

  ![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=nextdotjs)
  ![FastAPI](https://img.shields.io/badge/FastAPI-Python-009688?logo=fastapi)
  ![PostgreSQL](https://img.shields.io/badge/Database-SQLite%20%7C%20PostgreSQL-4169E1?logo=postgresql)
  ![Tests](https://img.shields.io/badge/Backend_tests-12%20passing-brightgreen)

  <img src="https://readme-typing-svg.demolab.com?font=Inter&size=18&pause=1800&color=0284C7&center=true&vCenter=true&width=620&lines=Upload+invoices+and+receipts;Extract+and+validate+financial+data;Review+every+result+with+source+text" alt="Upload, extract, validate, review" />
</div>

PaperPulse helps teams process invoices, receipts, and supporting documents. It extracts searchable invoice fields from digital PDFs, scans, images, spreadsheets, and text documents, checks financial consistency, and keeps uncertain results available for human review.

> AI extraction is assistive. Extracted values should be reviewed before being treated as approved financial data.

## At a glance

- Multi-file upload for PDF, JPG/JPEG, PNG, TIFF, XLSX, XLS, CSV, DOCX, and TXT.
- Digital PDF text extraction, OCR for scans and images, and multi-sheet spreadsheet parsing.
- Structured invoice data: invoice number/date, supplier/customer, subtotal, tax, total, currency, and line items.
- Arithmetic checks, duplicate detection, cross-document comparison, reviewer corrections, and reprocessing.
- Keyword, semantic, and hybrid search with owner-scoped API queries.
- Light and dark themes with responsive dashboard, batch upload, inspector, search, and cross-verification views.

## Workflow and architecture

```mermaid
flowchart LR
  U[Next.js workspace] -->|Multipart upload and REST| A[FastAPI API]
  A -->|Stream file and save metadata| DB[(SQLite or PostgreSQL)]
  A -->|Submit job| Q[Bounded in-process worker pool]
  Q --> P{Document parser}
  P -->|Digital PDF| PDF[PyMuPDF text extraction]
  P -->|Scans and images| OCR[OpenCV preprocessing and RapidOCR]
  P -->|XLSX XLS CSV| SHEET[Pandas and format parsers]
  P -->|DOCX TXT| TEXT[Text parser]
  PDF --> E[Schema-checked extractor]
  OCR --> E
  SHEET --> E
  TEXT --> E
  E -->|Optional provider| LLM[Gemini or OpenAI]
  E --> V[Grounding and financial validation]
  LLM --> V
  V --> DB
  V --> S[Keyword and semantic search]
  S --> DB
  DB --> U
```

The local implementation uses a bounded thread pool and an in-process vector index. Redis and pgvector appear in Docker Compose but are not wired into job processing or search. The current worker queue and semantic ranking are single-process features, not horizontally coordinated infrastructure. PDFs are parsed in page batches, but page text is retained for persistence, so memory use grows with document content. See [architecture and database schema](docs/ARCHITECTURE.md).

## Technology

| Layer | Technologies |
|---|---|
| Frontend | Next.js 15, React 19, TypeScript, Tailwind CSS, Lucide |
| API | FastAPI, Pydantic, Python |
| Persistence | SQLAlchemy, SQLite by default, PostgreSQL supported |
| Document processing | PyMuPDF, RapidOCR, OpenCV, Pillow, pandas, openpyxl, xlrd |
| Extraction and search | Deterministic extraction, optional Gemini/OpenAI, FastEmbed, NumPy |
| Local deployment | Docker Compose |

## Repository layout

```text
.
├── assets/                  # README and product imagery
├── backend/
│   ├── app/                 # API, database models, parsers, extraction, validation, search
│   ├── tests/               # Pytest suite
│   ├── evaluate.py          # Synthetic labeled benchmark generator and runner
│   └── requirements.txt
├── docs/                    # Architecture, AI prompts, QA audit
├── frontend/src/app/        # Dashboard and workflow pages
├── sample_data/             # Example documents
├── docker-compose.yml
├── EVALUATION_REPORT.md
└── README.md
```

## Requirements

- Python 3.12+ (the included Windows environment has also been used with Python 3.14).
- Node.js 22 and npm.
- Optional: Docker Desktop for Compose; API credentials only when enabling hosted LLM extraction.

## Run locally

### 1. Configure the backend

From the repository root:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Use the default `LLM_PROVIDER=none` for local deterministic extraction. To enable a provider, set `LLM_PROVIDER=auto` and configure `GEMINI_API_KEY` and/or `OPENAI_API_KEY` in `backend/.env`. Never commit real credentials.

Start the API:

```powershell
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### 2. Start the frontend

In a second terminal from the repository root:

```powershell
cd frontend
npm install
$env:NEXT_PUBLIC_API_URL = "http://localhost:8000"
npm run dev
```

Open <http://localhost:3000>. Interactive API documentation is at <http://localhost:8000/docs>.

### Environment configuration

`backend/.env.example` documents the API settings. Common options:

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | SQLite under `backend/data` | SQLAlchemy database URL; PostgreSQL URL supported |
| `LLM_PROVIDER` | `auto` | `none`, `auto`, `gemini`, or `openai` |
| `GEMINI_API_KEY` | unset | Optional Gemini credential |
| `OPENAI_API_KEY` | unset | Optional OpenAI credential |
| `MAX_FILE_SIZE_MB` | `100` | Per-file upload limit |
| `MAX_WORKERS` | `4` | In-process document worker count |
| `PDF_PAGE_BATCH_SIZE` | `25` | PDF page rasterization batch size |
| `OCR_DPI` | `200` | PDF OCR rendering resolution |
| `CORS_ORIGINS` | localhost origins | Allowed browser origins as a JSON list |
| `ENVIRONMENT` | `development` | Set `production` to require configured user tokens |
| `USER_TOKENS` | `{}` | Production JSON map of bearer token to stable user ID |
| `API_KEY` | unset | Optional `X-API-Key` gate |

## Docker Compose

```bash
docker compose up --build
```

The UI is exposed on port `13000`, API on `8001`; PostgreSQL and Redis are also started. Compose's Redis service is currently unused by the app. Configure non-development secrets and persistent backups before exposing services beyond a trusted local environment.

## API quick start

Upload one or more documents:

```bash
curl -X POST http://localhost:8000/api/documents/upload \
  -F "files=@../sample_data/demo_invoice.pdf"
```

The upload response includes document IDs and a `202 Accepted` status. Check processing status and inspect extracted values:

```bash
curl http://localhost:8000/api/documents/<DOCUMENT_ID>/status
curl http://localhost:8000/api/documents/<DOCUMENT_ID>
```

Search and cross-verify completed records:

```bash
curl "http://localhost:8000/api/documents/search?q=Northstar&mode=hybrid"
curl http://localhost:8000/api/cross-verify
```

In production, send the configured bearer token (`Authorization: Bearer …`) and optional API key (`X-API-Key: …`). Main routes:

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | Health response |
| `GET` | `/api/stats` | Owner-scoped dashboard metrics |
| `POST` | `/api/documents/upload` | Queue multi-file upload |
| `GET` | `/api/documents` | List and filter documents |
| `GET` | `/api/documents/{id}` | Extracted values, text, validation, history |
| `GET` | `/api/documents/{id}/status` | Processing status |
| `GET` | `/api/documents/search` | Keyword, semantic, or hybrid search |
| `PATCH` | `/api/documents/{id}/corrections` | Apply reviewer corrections and revalidate |
| `POST` | `/api/documents/{id}/reprocess` | Retry one document |
| `POST` | `/api/documents/reprocess-failed` | Retry owned failed documents |
| `DELETE` | `/api/documents/{id}` | Delete an owned document |
| `GET` | `/api/cross-verify` | Compare completed documents sharing an invoice number |

## Tests and evaluation

Run from `backend/`:

```powershell
python -m pytest tests -q
python evaluate.py
```

Build the frontend from `frontend/`:

```bash
npm run build
```

Latest recorded synthetic benchmark: **87.5% field accuracy (84/96)**, **75.0% exact match (9/12 valid documents)**, **12/12 valid fixture processing success**, **3/3 invalid fixture catches**, **908.64 ms average latency**, and **2,806.60 ms P95**. Results depend on machine and OCR inputs. This small generated dataset is a regression fixture, not representative production accuracy, throughput, or an SLA. Full methods and per-format timings are in [EVALUATION_REPORT.md](EVALUATION_REPORT.md).

Backend coverage includes parsers/OCR, extraction grounding, financial validation, API workflows, search, cross-verification, recovery, and owner isolation. The frontend production build validates compilation and static generation; it is not a browser end-to-end test suite.

## Security, privacy, and production limits

- Uploads are streamed with extension, MIME, and configured size checks; parser errors are recorded. Treat uploaded financial documents as sensitive data.
- Development uses a local owner. Production mode requires bearer-token-to-user configuration and API queries scope documents by owner.
- Configure TLS termination, strong secrets, restrictive CORS, database backups, retention/deletion policies, and private file storage before deployment.
- No malware-scanning service, production rate limiting, distributed durable job broker, or database row-level security is configured.
- The in-process queue and vector index do not coordinate across replicas. Use a durable worker broker and persistent vector-search backend before horizontal scale-out.
- External LLM calls may transmit document text to the configured provider. Review provider retention and privacy terms before enabling them.
- A recorded walkthrough is not included in this repository.

## Further documentation

- [Architecture and database schema](docs/ARCHITECTURE.md)
- [AI prompts and development disclosure](docs/AI_PROMPTS.md)
- [Repository audit](AUDIT_REPORT.md)
- [QA gap analysis](docs/QA_GAP_ANALYSIS.md)
- [Evaluation report](EVALUATION_REPORT.md)
- [Free Supabase + Render + Vercel deployment guide](docs/DEPLOY_SUPABASE_RENDER_VERCEL.md)
