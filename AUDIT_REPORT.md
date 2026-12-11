# PaperPulse Repository Audit

**Audit scope:** Active source, configuration, tests, prompts, and project documentation in the local `main` checkout. Generated dependencies, build output, caches, and runtime data are excluded.

## Assignment compliance

| Task | Status | Evidence and limits |
|---|---|---|
| 1. Document processing | Verified | `backend/app/services/document_processor.py` supports digital/scanned PDF, JPG/JPEG, PNG, TIFF, XLSX, XLS, CSV, DOCX, and TXT. Pages and sheets are parsed, images are preprocessed for OCR, and invalid input errors are handled. Automated tests cover representative formats and malformed files. PDF text/results are retained for persistence, so memory use is not constant for very large files. |
| 2. AI extraction | Implemented; provider not live-tested | `extractor.py` defines structured fields, schema validation, source grounding, prompt-injection delimiters, and deterministic fallback. Current automated suite runs without external LLM credentials; live Gemini/OpenAI behavior remains deployment-specific. |
| 3. Validation | Verified by tests | `validator.py` checks missing/invalid fields, arithmetic, duplicates, and cross-document discrepancies. OCR confidence can require review. |
| 4. Backend API | Verified by tests | `main.py` exposes upload, listing/detail/status, search, corrections, reprocessing, deletion, analytics, and cross-verification. OCR/extraction run in a bounded in-process worker pool with startup recovery. |
| 5. Database and search | Implemented with scale limits | SQLAlchemy models persist document metadata, page text, structured fields, errors, history, and embeddings. Keyword and semantic/hybrid search exist. Embedding ranking is process-local; Redis and pgvector are not wired into runtime. |
| 6. Frontend | Build verified | Next.js provides dashboard, batch upload, document inspector, semantic search, and cross-verification routes. Desktop uses a persistent sidebar; narrow layouts now provide a toggleable workspace navigation menu. Full interactive browser/viewport testing was not part of this audit run. |
| 7. Testing and evaluation | Verified | Backend suite: 12 passed. The regenerated synthetic benchmark reports 87.5% field accuracy, 75.0% exact match, 100% valid-fixture success, and 100% catch rate for intentionally invalid fixtures. See `EVALUATION_REPORT.md`. |

## Repository inventory

- **Frontend:** `frontend/src/app` (dashboard and five routes, layout, global CSS), `frontend/src/lib/api.ts`, and Next.js/TypeScript/package configuration.
- **Backend:** `backend/app` (FastAPI routes, configuration, SQLAlchemy database/models/schemas, parser, extractor, validator, search, and worker pipeline), `backend/tests`, `backend/evaluate.py`, requirements, and Dockerfile.
- **Deployment:** root `docker-compose.yml`, frontend/backend Dockerfiles.
- **Documentation:** `README.md`, `docs/ARCHITECTURE.md`, `docs/AI_PROMPTS.md`, `AUDIT_REPORT.md`, and `EVALUATION_REPORT.md`.

## Frontend theme update

The shared stylesheet defines a persistent light/dark theme. Light mode uses the cyan and deep-blue palette (`#38BDF8`, `#A5F3FC`, `#F8FAFC`, `#111827`). Dark mode uses the updated charcoal/neutral palette (`#181818`, `#888888`, `#F8F8F8`, `#C8C8C8`, `#A8A8A8`) with translucent glass surfaces and backdrop blur. The header theme switch is compact and animated. These are CSS presentation changes; API contracts and document workflows are unchanged. The production build was rerun successfully after the theme updates.

Dashboard upload summary cards now use larger Inter headings with responsive sizing and tighter tracking. File-type chips filter the document list; recent-upload rows link to document inspection and show processing-state badges. The selected format is passed through the frontend API client to the existing owner-scoped search route.

## Verification performed

- `cd backend; ..\backend\myenv\Scripts\python.exe -m pytest tests -q`: **12 passed**, 3 dependency deprecation/future warnings.
- `cd frontend; npm run build`: **successful**, all five app routes generated.
- `cd backend; ..\backend\myenv\Scripts\python.exe evaluate.py`: **successful**, 15 fixture files evaluated; exact metrics are in `EVALUATION_REPORT.md`.

## Known limits and remaining manual checks

- External Gemini/OpenAI calls require user-provided credentials and were not exercised here.
- Jobs use a local thread pool; multiple backend replicas do not share a durable queue or coordinate jobs. Redis is available in Compose but unused by the worker.
- Semantic vector ranking is process-local, not a distributed vector database.
- PDF pages are processed in bounded batches, but extracted page content is retained in memory and the database; very large documents still consume memory/storage proportional to their content.
- The evaluation set is generated and small. Collect a representative labeled corpus before treating its scores as production quality metrics.
- No recorded walkthrough video is included in the repository; record one manually if required for submission.
- No production deployment, browser console audit, or responsive-device click-through is claimed by these build and test commands.
