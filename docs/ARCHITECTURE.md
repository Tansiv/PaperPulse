# Architecture & Database Schema — PaperPulse

## Frontend presentation

The Next.js client initializes dark mode for first-time visitors, persists the user's light/dark selection in local storage, and applies it through the root `data-theme` attribute before rendering. The inline pre-hydration theme initializer intentionally changes only the root HTML attribute, which uses `suppressHydrationWarning`; React content begins from a consistent server/client default and applies a saved preference after hydration. Both palettes use logo-derived cyan/blue accents, layered glass surfaces, and a softly drifting aurora mesh background. Dark mode uses luminous blue/purple accents; light mode uses airy pale surfaces. Theme styling is isolated in `frontend/src/app/globals.css` and does not change the API or processing architecture. Motion effects include reduced-motion fallbacks.

### Workspace layout and interaction

The frontend is Next.js/React (there is no Astro app or `astro.config` in this repository). Dashboard and workspace pages share a viewport-height shell: desktop navigation remains visible at the left, and `.workspace-main-scroll` owns vertical scrolling independently of the shell. The sidebar's compact icon-rail preference is stored in browser `localStorage`; its logo remains at the top while the navigation list scrolls. At narrow viewport widths, the sidebar is replaced by a toggleable slide-over navigation drawer with a backdrop, close control, and Escape-key dismissal. The account section displays the user's name, generated initials, email, and existing Supabase sign-out action; the review count remains available on the Document Inspector navigation item. Successful sign-in briefly presents an animated thank-you screen before showing the dashboard; sign-out clears the password and presents the same animation before returning to authentication. Both transitions prominently show the PaperPulse app icon and honor reduced-motion preferences. Desktop navigation sidebars and the mobile drawer show “© 2026 PaperPulse — Tansiv Jubayer. All rights reserved.” below the account controls; the login form uses the same notice. Shared design tokens, glass surfaces, responsive aurora backdrop, button/focus/disabled/hover states, and reduced-motion handling live in `frontend/src/app/globals.css`.

### Profile name storage

The display name is stored in Supabase Auth `auth.users.raw_user_meta_data` under `full_name` during `signUp({ options: { data } })`. Sign-in does not overwrite it; if metadata is empty, the frontend derives a display label from the email prefix. Password recovery uses `resetPasswordForEmail` and the recovery session calls `updateUser({ password })`, which updates Supabase Auth credentials. There is no application `users` table or password column, so no SQL schema migration is needed. The reset email redirects to the current app origin, which must be included in Supabase Auth Redirect URLs.

## System Architecture

```mermaid
flowchart LR
    U["Next.js Web UI"] -->|Multipart Upload / REST| API["FastAPI REST API"]
    API -->|Store Raw File| FS["Object / File Storage"]
    API -->|Persist Metadata & Queue| DB["SQLite / PostgreSQL"]
    API -->|Submit in-process job| WQ["Bounded ThreadPoolExecutor"]

    WQ --> P["Document Processor"]
    P -->|Digital PDF| PYM["PyMuPDF (Batched Pages)"]
    P -->|Scanned PDF / JPG / PNG / TIFF| OCR["OpenCV Preprocess + RapidOCR"]
    P -->|XLSX / XLS / CSV| XLS["Pandas + OpenPyXL + XLRD"]

    PYM --> EXT["AI Extractor (Gemini / Deterministic)"]
    OCR --> EXT
    XLS --> EXT

    EXT --> VAL["Validation & Cross-Verification Engine"]
    VAL --> EMB["Semantic Vector Index (384-d Embeddings)"]
    EMB -->|Persist vector blob| DB
    EMB -->|Rank candidates| IDX["Process-local NumPy vector index"]
    U -->|Extracted fields + validation findings| REVIEW[Optional Gemini review endpoint]
    REVIEW -->|Structured advisory only| U
```

The optional review endpoint is `POST /api/documents/{doc_id}/ai-review`. It authenticates the request, checks document ownership, and accepts completed documents only. It sends a compact JSON payload of extracted invoice fields and validation issues to Gemini. The response is schema-validated and returned to the inspector without changing or persisting the document. The API key remains backend-only and is sent to Google using the `x-goog-api-key` header. Enable the feature with `LLM_PROVIDER=gemini` and `GEMINI_API_KEY`; if Gemini is not configured, the endpoint returns a configuration error.

### Key Design Decisions
1. **Batched PDF Processing (`PDF_PAGE_BATCH_SIZE = 25`)**: PDF pages are rasterized in batches with automatic per-page digital-vs-OCR routing (`PDF_TEXT_THRESHOLD = 30` chars). Extracted page text and OCR results are retained for persistence, so total memory use still grows with document size.
2. **Self-Contained OCR (`RapidOCR` + `OpenCV`)**: Uses ONNXRuntime-based OCR with CLAHE contrast enhancement, denoising, and upscaling — no external Tesseract/Poppler system binaries required, while still handling poor-quality scans and multi-frame TIFFs.
3. **Zero-Hallucination Extraction**: Both LLM prompts and the deterministic fallback return `null` for missing/uncertain fields rather than fabricating values.
4. **Cross-Verification Engine**: Groups processed documents by `invoice_number` to detect `PDF-PDF` and `PDF-Excel/CSV` discrepancies in totals, tax, dates, and supplier names.
5. **Job and search limits**: Jobs run in a process-local thread pool, with queued-job recovery at startup. Redis in Compose is not currently connected to the application. Semantic embeddings are stored as database blobs and candidate vectors are ranked in a process-local NumPy index; pgvector is not used by the current search code.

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
        string owner_id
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

Production users authenticate with Supabase Auth email/password. The API verifies each bearer access token by calling the configured Supabase Auth `/user` endpoint, then scopes queries to `documents.owner_id = supabase:<verified-user-id>`. The publishable/anon key is used only to call Auth; never put the service-role key in the frontend. `USER_TOKENS` remains a temporary fallback when Supabase Auth is not configured. Unowned/legacy rows are hidden in production; migrate ownership deliberately before removing the fallback. Database row-level security is not configured because access is mediated by the API, so direct database credentials must remain restricted to the backend.
