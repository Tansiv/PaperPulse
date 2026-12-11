<div align="center">

  <img src="https://capsule-render.vercel.app/api?type=waving&color=0:0369a1,50:0284c7,100:38bdf8&height=190&section=header&animation=twinkling" width="100%" alt="" />

  <img src="assets/PaperPulse_app_Icon.png" width="124" alt="PaperPulse logo" />

  # PaperPulse

  **Turn invoices, receipts, and business files into reviewable financial data.**

  [![Live demo](https://img.shields.io/badge/Live%20Demo-Open%20PaperPulse-0284c7?logo=vercel&logoColor=white)](https://paper-pulse-two.vercel.app/)
  ![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=nextdotjs)
  ![FastAPI](https://img.shields.io/badge/FastAPI-Python-009688?logo=fastapi)
  ![Supabase](https://img.shields.io/badge/Auth%20%26%20Database-Supabase-3ecf8e?logo=supabase&logoColor=white)

  <img src="https://readme-typing-svg.demolab.com?font=Inter&size=18&pause=1800&color=0284C7&center=true&vCenter=true&width=640&lines=Upload+business+documents;Extract+and+validate+financial+fields;Review+results+in+a+secure+workspace" alt="Upload, extract, validate, review" />

  <img src="assets/pp-pulse.svg" width="640" alt="" />

  <img src="assets/pp-pipeline.svg" width="760" alt="Upload, extract, validate, review" />

  <br />

  ![React](https://img.shields.io/badge/React-19-20232a?style=flat-square&logo=react&logoColor=61dafb)
  ![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?style=flat-square&logo=typescript&logoColor=white)
  ![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-4-06b6d4?style=flat-square&logo=tailwindcss&logoColor=white)
  ![Python](https://img.shields.io/badge/Python-3.12+-3776ab?style=flat-square&logo=python&logoColor=white)
  ![Node.js](https://img.shields.io/badge/Node.js-22+-339933?style=flat-square&logo=nodedotjs&logoColor=white)
  ![Gemini](https://img.shields.io/badge/Gemini-optional-8e75b2?style=flat-square&logo=googlegemini&logoColor=white)
  ![Docker](https://img.shields.io/badge/Docker-ready-2496ed?style=flat-square&logo=docker&logoColor=white)
  ![Render](https://img.shields.io/badge/API-Render-46e3b7?style=flat-square&logo=render&logoColor=black)
  ![Vercel](https://img.shields.io/badge/Frontend-Vercel-000000?style=flat-square&logo=vercel&logoColor=white)

  <br />

  [![Live Demo](https://img.shields.io/badge/Live%20Demo-0284c7?style=for-the-badge)](#live-demo)
  [![Features](https://img.shields.io/badge/Features-0369a1?style=for-the-badge)](#key-features)
  [![Architecture](https://img.shields.io/badge/Architecture-0284c7?style=for-the-badge)](#architecture)
  [![Stack](https://img.shields.io/badge/Stack-0369a1?style=for-the-badge)](#technology-stack)
  [![Getting Started](https://img.shields.io/badge/Getting%20Started-0284c7?style=for-the-badge)](#getting-started)
  [![Tests](https://img.shields.io/badge/Tests-0369a1?style=for-the-badge)](#tests--evaluation)
  [![Deploy](https://img.shields.io/badge/Deploy-0284c7?style=for-the-badge)](#deployment)
  [![Security](https://img.shields.io/badge/Security-0369a1?style=for-the-badge)](#security--privacy)

</div>

PaperPulse is an AI-assisted document intelligence workspace for invoices, receipts, and supporting business files. It combines file parsing and OCR with structured extraction, financial checks, and a reviewer-friendly web application.

<img src="assets/pp-divider.svg" width="100%" height="10" alt="" />

<a id="live-demo"></a>

## Live Demo & Authentication

Open the [PaperPulse live application](https://paper-pulse-two.vercel.app/). The application uses Supabase email/password authentication; there is no shared public demo credential. Sign-in uses email and password; account creation also requests a full/display name.

### Dashboard preview

See the workspace in both themes. Select a screenshot to open the full-size image.

<table>
  <thead>
    <tr>
      <th scope="col" width="50%">Light theme</th>
      <th scope="col" width="50%">Dark theme</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><a href="assets/Dashboard_light.png"><img src="assets/Dashboard_light.png" alt="Full-size preview of the PaperPulse dashboard in light theme" /></a></td>
      <td><a href="assets/Dashboard_Dark.png"><img src="assets/Dashboard_Dark.png" alt="Full-size preview of the PaperPulse dashboard in dark theme" /></a></td>
    </tr>
  </tbody>
</table>

<p align="center"><sub>Sample dashboard previews. The live workspace may show your own documents and account.</sub></p>

### Sign-in and account recovery

1. Enter your email and password to sign in, or choose **Create an account** and provide your full/display name to register.
2. If email confirmation is enabled for the Supabase project, confirm the message sent to your inbox, then sign in.
3. Use the workspace to upload a small, non-sensitive invoice or sample file. Try the dashboard, document inspector, search, and cross-verification.
4. If needed, choose **Forgot password?** and follow the email link to set a new password. Supabase Auth stores the updated password credential. Configure the Supabase Auth redirect URL to include your deployed app origin and local development origin. The login screen shows a brief thank-you animation after successful sign-in. The sidebar shows your saved profile and **Sign out** clears password state. The side panel displays "© 2026 PaperPulse — Tansiv Jubayer. All rights reserved." below the account controls; the login footer repeats the same notice.

> [!NOTE]
> Access depends on the live Supabase Auth configuration and API being available. If registration is disabled or confirmation cannot be completed, the project owner must enable/configure email sign-up or provision access through the Supabase project.

> [!TIP]
> The API can take time to wake on a free Render instance. Check [API health](https://paperpulse-api.onrender.com/api/health) if the workspace cannot load.

> [!WARNING]
> Do not enter sensitive production documents into a public demonstration.

<img src="assets/pp-divider.svg" width="100%" height="10" alt="" />

<a id="key-features"></a>

## Key Features

<table>
<tr>
<td width="50%" valign="top">

#### Ingestion & Extraction

- Ingest PDF, JPG/JPEG, PNG, TIFF, XLSX, XLS, CSV, DOCX, and TXT documents.
- Extract digital PDF text and OCR scanned pages/images with OpenCV preprocessing and RapidOCR.
- Parse spreadsheet workbooks and multiple sheets, plus CSV delimiter and encoding variants.
- Extract invoice fields using Google Gemini when configured, with deterministic local extraction available when it is not.

</td>
<td width="50%" valign="top">

#### Validation & Review

- Validate required fields, arithmetic, duplicates, and cross-document consistency; surface uncertain data for review.
- Search by keyword, semantic meaning, or hybrid mode; inspect source text, make corrections, and reprocess files.
- Compare matching invoices across PDF/PDF and PDF/spreadsheet records.
- Generate an optional Gemini-powered invoice review brief in Document Inspector, grounded in the stored extracted fields and validation findings. It offers review points and suggested checks without changing or approving a record.

</td>
</tr>
<tr>
<td width="50%" valign="top">

#### Access & Security

- Authenticate workspace users with Supabase Auth; API data access is scoped to the verified user.
- Provide a Supabase email password-recovery flow that updates the Auth credential; the login screen and workspace side panel display the exact notice “© 2026 PaperPulse — Tansiv Jubayer. All rights reserved.”

</td>
<td width="50%" valign="top">

#### Workspace Experience

- Use a persistent desktop sidebar and an accessible small-screen navigation drawer. The sidebar account area consolidates user identity and sign-out; the inspector navigation displays a review count.
- Collapse the desktop sidebar to an icon rail or expand it to show labels. This preference persists in browser `localStorage`; the brand logo remains fixed at the top while navigation items scroll.
- Keep the workspace frame fixed while its main pane scrolls independently, with responsive sizing, theme tokens, focus states, and consistent button feedback.
- Use a logo-colored aurora background and translucent glass surfaces across the workspace. Dark mode is the first-visit default; the theme switch persists a user's light/dark choice. File-format filters use distinct, accessible icons with counts.
- Show a brief animated thank-you experience after sign-in and sign-out with the PaperPulse app icon prominently displayed. Motion honors reduced-motion preferences.

</td>
</tr>
</table>

<img src="assets/pp-divider.svg" width="100%" height="10" alt="" />

<a id="application-areas"></a>

## Application Areas

| Area | Purpose |
|---|---|
| **Dashboard** | Metrics, recent activity, uploads, filters, and document actions |
| **Batch Upload** | Submit multiple supported files for processing |
| **Document Inspector** | Review extracted fields, source text, validation, and processing history |
| **Cross-verification** | Compare documents with matching invoice numbers |
| **Semantic Search** | Search document records by terms or meaning |

<img src="assets/pp-divider.svg" width="100%" height="10" alt="" />

<a id="architecture"></a>

## Architecture

```mermaid
flowchart LR
  B[Browser] --> UI[Next.js 15 / React 19 on Vercel]
  UI -->|Email/password session| AUTH[Supabase Auth]
  UI -->|REST + bearer access token| API[FastAPI on Render]
  API -->|Verify token and user| AUTH
  API --> DB[(SQLite local / PostgreSQL compatible)]
  API --> JOB[Bounded in-process worker pool]
  JOB --> PARSE[PDF, OCR, spreadsheet, DOCX/TXT parsers]
  PARSE --> EXTRACT[Gemini optional / deterministic extractor]
  EXTRACT --> VALIDATE[Grounding, financial validation, cross-checks]
  VALIDATE --> DB
  VALIDATE --> SEARCH[Keyword + process-local semantic search]
  API --> FILES[Backend local upload directory]
```

Production deployment uses Vercel for the Next.js frontend, Render for the FastAPI API, Supabase Auth for login, and a PostgreSQL-compatible database such as Supabase Postgres. The backend validates bearer tokens with Supabase Auth and derives the document owner from the verified user identity. The required profile name is stored as `full_name` in the Supabase Auth user's `user_metadata`; there is no separate application user table or backend name column. On account creation, the supplied name is saved to that metadata, and older sessions without it fall back to a readable name derived from the email prefix. Sign-in does not overwrite the saved name. Password recovery uses Supabase Auth email links, then `auth.updateUser({ password })` updates the credential in Supabase Auth; no separate application password table or SQL migration is used. No SQL migration is required for profile or password recovery.

### Important operational limits

> [!IMPORTANT]
> Review these limits before relying on the hosted deployment.

- The original uploaded files are stored on the backend filesystem. Supabase Storage is **not integrated**; ephemeral Render filesystems can lose uploads after restart or redeploy.
- Background processing uses a bounded in-process thread pool. It is not a durable distributed queue and does not coordinate across multiple API instances.
- Semantic vectors are persisted as database blobs and ranked using a process-local NumPy index. Redis and pgvector are not connected to the runtime search path.
- PDF pages are processed in batches, but extracted content is retained for persistence, so memory requirements still increase with document size.
- Free hosting plans can sleep, impose quotas, or change availability. The deployment is suitable for a demo, not a high-availability or durability guarantee.

<img src="assets/pp-divider.svg" width="100%" height="10" alt="" />

<a id="technology-stack"></a>

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 15, React 19, TypeScript, Tailwind CSS 4, Lucide |
| API | FastAPI, Python, Pydantic, SQLAlchemy |
| Authentication | Supabase Auth email/password; browser session with API bearer token |
| Database | SQLite for local development; PostgreSQL-compatible production configuration |
| Document processing | PyMuPDF, OpenCV, RapidOCR, Pillow, pandas, openpyxl, xlrd |
| AI features | Gemini structured extraction and grounded invoice review assistant; deterministic extraction fallback |
| Search | Keyword search, FastEmbed embeddings, NumPy process-local ranking |
| Hosting | Vercel, Render, Supabase |

<img src="assets/pp-divider.svg" width="100%" height="10" alt="" />

<a id="repository-structure"></a>

## Repository Structure

<details>
<summary><b>Expand the repository tree</b></summary>

```text
assets/                              README images and product assets
backend/
  app/                               FastAPI routes, models, parsing, OCR, extraction, validation
  tests/                             Backend automated tests
  data/                              Local database and upload runtime data (not for Git)
  Dockerfile                         Render/container runtime
  requirements.txt                  Python dependencies
  pyproject.toml                     Pytest configuration
  evaluate.py                        Synthetic dataset generation and benchmark
  .env.example                       Backend environment template
frontend/
  src/app/                           Next.js routes, workspace UI, global styling
  src/components/                    Shared UI and authentication components
  src/lib/                            API, Supabase, and frontend utilities
  package.json                       Frontend scripts and dependencies
  next.config.ts                     Next.js configuration
  .env.example                       Browser-safe frontend environment template
docs/                                Architecture, AI prompts, QA, deployment guide
sample_data/                         Synthetic document fixtures
README.md                            Project overview and developer guide
AUDIT_REPORT.md                      Repository implementation audit
EVALUATION_REPORT.md                 Benchmark methodology and measured results
docker-compose.yml                   Local multi-service development configuration
```

</details>

> [!NOTE]
> This is a **Next.js** application. The repository has no Astro configuration or Astro runtime; frontend styling uses the shared global stylesheet and component styles in `frontend/src/app`.

<img src="assets/pp-divider.svg" width="100%" height="10" alt="" />

<a id="getting-started"></a>

## Getting Started

### Prerequisites

- Python 3.12 or later
- Node.js 22 or later and npm
- Optional: a Google Gemini API key for Gemini-backed extraction
- Optional: Supabase project credentials for local email/password authentication

### 1. Configure the backend

From the repository root, create and activate a virtual environment, install dependencies, and copy the example configuration:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

On macOS/Linux, activate with `source .venv/bin/activate` and copy with `cp .env.example .env`.

Edit `backend/.env` as needed. Local defaults use SQLite. To use Gemini, set `LLM_PROVIDER=gemini`, provide `GEMINI_API_KEY`, and use an available model such as `GEMINI_MODEL=gemini-3.5-flash-lite`; without a key, set `LLM_PROVIDER=none` for deterministic extraction. Start the API from `backend/`:

> [!IMPORTANT]
> Keep `GEMINI_API_KEY` only in the backend environment (local `backend/.env`, or Render service environment variables). Gemini API requests send the key in Google's `x-goog-api-key` request header; the frontend never receives it. The Inspector's **Generate review** action sends the selected document's extracted invoice fields and validation findings to Gemini. Configure the key to enable it; otherwise, the endpoint returns an explanatory unavailable response. Rotate a key if it has been shared or exposed.

```bash
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

API documentation is available at <http://localhost:8000/docs>.

### 2. Configure and run the frontend

In a second terminal, from the repository root:

```powershell
cd frontend
npm install
Copy-Item .env.example .env.local
npm run dev
```

Set `NEXT_PUBLIC_API_URL=http://localhost:8000`. For Supabase sign-in, also set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` using the project URL and publishable/anon key. Visit <http://localhost:3000>.

### Environment variables

<details>
<summary><b>Expand the environment variable reference</b></summary>

<br />

| Variable | Service | Description |
|---|---|---|
| `DATABASE_URL` | Backend | Optional SQLAlchemy database URL; defaults to local SQLite |
| `ENVIRONMENT` | Backend | Set to `production` to enable production auth requirements |
| `CORS_ORIGINS` | Backend | JSON array of exact allowed browser origins |
| `SUPABASE_URL` | Backend | Supabase project URL used for token validation |
| `SUPABASE_ANON_KEY` | Backend | Supabase publishable/anon key used by the Auth API; not service-role |
| `GEMINI_API_KEY` | Backend | Google AI API key for Gemini extraction and AI review; keep private |
| `LLM_PROVIDER` | Backend | `gemini` or `none` |
| `GEMINI_MODEL` | Backend | Gemini model identifier; default is `gemini-3.5-flash-lite` |
| `MAX_FILE_SIZE_MB` | Backend | Upload size limit |
| `MAX_WORKERS` | Backend | In-process worker concurrency |
| `PDF_PAGE_BATCH_SIZE` | Backend | Number of PDF pages processed in each batch |
| `OCR_DPI` | Backend | PDF rasterization resolution |
| `NEXT_PUBLIC_API_URL` | Frontend | Backend origin, without a trailing slash |
| `NEXT_PUBLIC_SUPABASE_URL` | Frontend | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Frontend | Browser-safe Supabase publishable/anon key |

</details>

> [!CAUTION]
> Copy `backend/.env.example` and `frontend/.env.example`. Never commit `.env` files, database passwords, `GEMINI_API_KEY`, Supabase service-role keys, or access tokens. Never put server secrets in `NEXT_PUBLIC_*` variables.

<img src="assets/pp-divider.svg" width="100%" height="10" alt="" />

<a id="tests--evaluation"></a>

## Tests & Evaluation

Run backend tests and the synthetic evaluation from `backend/`:

```bash
python -m pytest tests -q
python evaluate.py
```

Check and build the frontend from `frontend/`:

```bash
npm run lint
npm run build
```

<div align="center">

![Field accuracy](https://img.shields.io/badge/Field%20accuracy-87.5%25%20(84%2F96)-0284c7?style=for-the-badge)
![Exact document match](https://img.shields.io/badge/Exact%20document%20match-75.0%25%20(9%2F12)-0ea5e9?style=for-the-badge)
![Valid fixtures](https://img.shields.io/badge/Valid%20fixtures-12%2F12-16a34a?style=for-the-badge)
![Malformed catches](https://img.shields.io/badge/Malformed%20catches-3%2F3-16a34a?style=for-the-badge)
![Mean](https://img.shields.io/badge/Mean-1%2C754.83%20ms-475569?style=for-the-badge)
![P95](https://img.shields.io/badge/P95-5%2C343.54%20ms-475569?style=for-the-badge)

</div>

The latest local synthetic evaluation reports **87.5% field accuracy (84/96)**, **75.0% exact document match (9/12)**, **12/12 valid fixture success**, **3/3 intentionally malformed fixture catches**, **1,754.83 ms mean processing time**, and **5,343.54 ms P95**. The benchmark uses a small generated corpus and deterministic extraction; it is a regression baseline, not a production quality or throughput guarantee. Consult [EVALUATION_REPORT.md](EVALUATION_REPORT.md) for dataset and method details.

<img src="assets/pp-divider.svg" width="100%" height="10" alt="" />

<a id="deployment"></a>

## Deployment

Use the [step-by-step Supabase, Render, and Vercel deployment guide](docs/DEPLOY_SUPABASE_RENDER_VERCEL.md). It covers environment setup, authentication, exact CORS configuration, health checks, free-tier constraints, and deployment verification. The configured frontend URL is [paper-pulse-two.vercel.app](https://paper-pulse-two.vercel.app/); API health is at [paperpulse-api.onrender.com/api/health](https://paperpulse-api.onrender.com/api/health).

<img src="assets/pp-divider.svg" width="100%" height="10" alt="" />

<a id="documentation"></a>

## Documentation

| Document | Link |
|---|---|
| Architecture and database schema | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| AI prompts and disclosure | [docs/AI_PROMPTS.md](docs/AI_PROMPTS.md) |
| QA gap analysis | [docs/QA_GAP_ANALYSIS.md](docs/QA_GAP_ANALYSIS.md) |
| Evaluation report | [EVALUATION_REPORT.md](EVALUATION_REPORT.md) |
| Deployment guide | [docs/DEPLOY_SUPABASE_RENDER_VERCEL.md](docs/DEPLOY_SUPABASE_RENDER_VERCEL.md) |
| Repository audit | [AUDIT_REPORT.md](AUDIT_REPORT.md) |

<img src="assets/pp-divider.svg" width="100%" height="10" alt="" />

<a id="security--privacy"></a>

## Security & Privacy

> [!WARNING]
> Treat uploaded invoices and receipts as sensitive data; use synthetic or non-sensitive files in demonstrations.

- Treat uploaded invoices and receipts as sensitive data; use synthetic or non-sensitive files in demonstrations.
- Production API routes require a valid Supabase Auth bearer token and scope document records to the authenticated owner.
- Keep database credentials, AI keys, Supabase service-role keys, and tokens out of source control. Rotate any credential that has been exposed.
- Gemini-backed extraction sends extracted document content to Google's API. Review applicable data-handling requirements before processing confidential files.
- Configure exact CORS origins and TLS for deployments. Do not disable authentication to work around a token or deployment issue.

<div align="center">

  <img src="assets/pp-pulse.svg" width="520" alt="" />

  <img src="https://capsule-render.vercel.app/api?type=waving&color=0:38bdf8,50:0284c7,100:0369a1&height=120&section=footer&animation=twinkling" width="100%" alt="" />

</div>
