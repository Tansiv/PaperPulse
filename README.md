<div align="center">
  <img src="assets/PaperPulse_app_Icon.png" width="132" alt="PaperPulse logo" />

  # PaperPulse

  **From business documents to reviewable financial data.**

  ![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=nextdotjs)
  ![FastAPI](https://img.shields.io/badge/FastAPI-Python-009688?logo=fastapi)
  ![PostgreSQL](https://img.shields.io/badge/Database-SQLite%20%7C%20PostgreSQL-4169E1?logo=postgresql)
  ![Tests](https://img.shields.io/badge/Backend%20tests-14%20passing-brightgreen)

  <img src="https://readme-typing-svg.demolab.com?font=Inter&size=18&pause=1800&color=0284C7&center=true&vCenter=true&width=640&lines=Upload+invoices%2C+receipts+and+spreadsheets;Extract+and+check+financial+fields;Review+results+with+source+text" alt="Upload, extract, validate, review" />
</div>

PaperPulse is an AI-assisted document intelligence app for invoices, receipts, and supporting business files. It parses digital and scanned documents, extracts structured invoice fields, checks arithmetic and duplicate records, and gives reviewers a workspace to search, inspect, and correct results.

> **Live demo:** [Open PaperPulse](https://paper-pulse-two.vercel.app/) · [Check API health](https://paperpulse-api.onrender.com/api/health)
>
> This repository now includes Supabase Auth email/password sign-in. The live deployment will use it after the updated frontend is deployed and the Supabase Auth environment variables below are set in Vercel and Render. Free Render services may sleep when idle.

## What it does

- Accepts batches of PDF, JPG/JPEG, PNG, TIFF, XLSX, XLS, CSV, DOCX, and TXT files.
- Extracts embedded PDF text; uses OpenCV preprocessing and RapidOCR for scanned pages and images.
- Parses multiple spreadsheet sheets and CSV delimiter/encoding variants.
- Extracts invoice number/date, supplier/customer, subtotal, tax, total, currency, and line items.
- Uses **Google Gemini only** when configured; schema and source-grounding checks run on provider output. If Gemini is unavailable or disabled, deterministic local extraction is used.
- Flags missing/ambiguous fields and financial inconsistencies for human review.
- Provides keyword, semantic, and hybrid search, document correction/reprocessing, and cross-document checks.

## Product areas

| Area | Use |
|---|---|
| Dashboard | Metrics, upload, search, status filters, and document actions |
| Batch Upload | Submit multiple supported files |
| Document Inspector | Review extracted fields, source text, validation, and history |
| Cross-verification | Compare completed records sharing an invoice number |
| Semantic Search | Find records by keyword or meaning |

## Architecture

```mermaid
flowchart LR
  UI[Next.js on Vercel] -->|REST and multipart| API[FastAPI on Render]
  API -->|Metadata and extracted records| DB[(SQLite or PostgreSQL / Supabase)]
  API --> W[Bounded in-process worker pool]
  W --> P{Parser}
  P --> PDF[PyMuPDF]
  P --> OCR[OpenCV + RapidOCR]
  P --> XLS[Pandas / OpenPyXL / XLRD]
  P --> DOC[DOCX / TXT]
  PDF --> E[Gemini or deterministic extraction]
  OCR --> E
  XLS --> E
  DOC --> E
  E --> V[Grounding and financial validation]
  V --> DB
  V --> IDX[Keyword + process-local semantic index]
  UI -->|Supabase access token| API
```

In production, users sign in through Supabase Auth. The frontend persists and refreshes the user session, and the API validates each access token against Supabase Auth before deriving the document owner ID. The legacy `USER_TOKENS` option remains only as a migration fallback when Supabase Auth is not configured; remove it from Render after auth is live.

### Important deployment trade-offs

- Current uploads are stored on the backend's local filesystem; **Supabase Storage is not integrated**. Render's free filesystem is ephemeral, so original files can disappear after restart/redeploy.
- Jobs use an in-process thread pool; Redis in Compose is unused. The queue does not coordinate across replicas or survive process loss.
- Semantic vectors are stored in SQL blobs and ranked in a process-local NumPy index. pgvector is not wired into search.
- PDF parsing reads pages in batches, but extracted text is retained for persistence; memory use still grows with document content.
- The deployed frontend and API health endpoint were checked on 2026-12-12 and returned HTTP 200. This verifies that the page and health route respond, not an authenticated browser workflow, durable upload retention, production uptime, or load capacity.

## Technology stack

| Layer | Main tools |
|---|---|
| Frontend | Next.js 15, React 19, TypeScript, Tailwind CSS |
| API | FastAPI, Pydantic, Python |
| Database | SQLAlchemy, SQLite local, PostgreSQL compatible |
| Processing | PyMuPDF, OpenCV, RapidOCR, Pillow, pandas, openpyxl, xlrd |
| AI | Google Gemini API (optional); deterministic fallback |
| Semantic search | FastEmbed and NumPy process-local index |
| Hosting | Vercel frontend, Render API, Supabase PostgreSQL-compatible database |

## Repository map

```text
assets/                         README/product imagery
backend/app/                    API, models, parsers, extraction, validation, search
backend/tests/                  Pytest suite
backend/evaluate.py             Synthetic dataset generator and benchmark
backend/.env.example             Safe local configuration template
frontend/src/app/               Dashboard and workflow pages
frontend/src/lib/api.ts          Browser API client and bearer-token header
docs/ARCHITECTURE.md             Architecture and schema diagrams
docs/AI_PROMPTS.md               Gemini prompt and AI disclosure
docs/DEPLOY_SUPABASE_RENDER_VERCEL.md  Hosting setup and limitations
EVALUATION_REPORT.md             Synthetic benchmark results
```

## Run locally

### Requirements

- Python 3.12+ (Python 3.14 has also been used in the included Windows environment)
- Node.js 22+ and npm
- Optional: Gemini API key for provider-based extraction

### Backend

From the repository root, in one terminal:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `backend/.env` if enabling Gemini. Use `LLM_PROVIDER=gemini` and set `GEMINI_API_KEY`; otherwise use `LLM_PROVIDER=none`. Start the API:

```powershell
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### Frontend

In a second terminal:

```powershell
cd frontend
npm install
Copy-Item .env.example .env.local
# Edit .env.local with your API URL and Supabase project URL/publishable key.
npm run dev
```

Open <http://localhost:3000>. API docs are at <http://localhost:8000/docs>. Local development defaults to SQLite and a local owner; no hosted database is required.

## Configuration reference

`backend/.env.example` contains safe defaults. Common settings:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | SQLite by default; PostgreSQL URL supported |
| `LLM_PROVIDER` | `gemini` or `none` |
| `GEMINI_API_KEY` | Google AI API key, required only for Gemini |
| `GEMINI_MODEL` | Gemini model name |
| `MAX_FILE_SIZE_MB` | Upload size limit (default 100 MB) |
| `MAX_WORKERS` | In-process worker count |
| `PDF_PAGE_BATCH_SIZE` | PDF rendering batch size |
| `OCR_DPI` | PDF rasterization resolution |
| `CORS_ORIGINS` | JSON list of exact browser origins |
| `ENVIRONMENT` | Set to `production` to require authenticated API access |
| `SUPABASE_URL` | Backend-only Supabase project URL used to verify access tokens |
| `SUPABASE_ANON_KEY` | Backend Auth API key (publishable/anon; never use the service-role key) |

Frontend environment (`frontend/.env.example`): `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Never put `DATABASE_URL`, `GEMINI_API_KEY`, or service-role keys in Git or `NEXT_PUBLIC_*` variables. The publishable/anon key is safe to expose; the service-role key is not.

## API quick start

Upload a supported file:

```bash
curl -X POST https://paperpulse-api.onrender.com/api/documents/upload \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -F "files=@sample_data/demo_invoice.pdf"
```

Useful endpoints:

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Service health |
| `GET` | `/api/stats` | Owner-scoped dashboard metrics |
| `POST` | `/api/documents/upload` | Upload and queue files |
| `GET` | `/api/documents/{id}/status` | Processing status |
| `GET` | `/api/documents/{id}` | Extracted values, text, validation, history |
| `GET` | `/api/documents/search` | Keyword, semantic, or hybrid search |
| `PATCH` | `/api/documents/{id}/corrections` | Save reviewer corrections |
| `POST` | `/api/documents/{id}/reprocess` | Reprocess a document |
| `GET` | `/api/cross-verify` | Compare records sharing an invoice number |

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

Latest recorded synthetic evaluation: **87.5% field accuracy (84/96)**, **75% exact document match (9/12)**, **12/12 valid fixture success**, **3/3 malformed fixture catches**, **908.64 ms mean** and **2,806.60 ms P95**. The backend suite now has **14 passing tests**, including Supabase Auth verification and owner isolation. The dataset contains only 15 generated cases; these are regression measurements, not a production accuracy or throughput guarantee. Full results and per-format timing are in [EVALUATION_REPORT.md](EVALUATION_REPORT.md).

## Deploy

See [the full Supabase, Render, and Vercel deployment guide](docs/DEPLOY_SUPABASE_RENDER_VERCEL.md). It covers Supabase Auth setup, CORS, environment variables, free-tier limits, and the current local-file-storage limitation.

## Security and privacy notes

- Uploaded files may contain sensitive financial information. Use non-sensitive sample files for public demos.
- Production API queries are owner-scoped and require a valid Supabase Auth access token. The current UI supports email/password sign-up and sign-in; configure email confirmation and password recovery policies in Supabase before inviting real users.
- Configure exact CORS origins, rotate exposed credentials, and use TLS. Never disable authentication on a public production API to bypass a token problem.
- Gemini sends document text to Google's API when enabled. Confirm your data-handling requirements before using real financial documents.

## Project documentation

- [Architecture and database schema](docs/ARCHITECTURE.md)
- [AI prompt and disclosure](docs/AI_PROMPTS.md)
- [QA gap analysis](docs/QA_GAP_ANALYSIS.md)
- [Evaluation report](EVALUATION_REPORT.md)
- [Deployment guide](docs/DEPLOY_SUPABASE_RENDER_VERCEL.md)
