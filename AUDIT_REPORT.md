# PaperPulse Repository Audit

**Audit scope:** Active source, configuration, tests, prompts, and project documentation in the local `main` checkout. Generated dependencies, build output, caches, and runtime data are excluded.

## Assignment compliance

| Task | Status | Evidence and limits |
|---|---|---|
| 1. Document processing | Verified | `backend/app/services/document_processor.py` supports digital/scanned PDF, JPG/JPEG, PNG, TIFF, XLSX, XLS, CSV, DOCX, and TXT. Pages and sheets are parsed, images are preprocessed for OCR, and invalid input errors are handled. Automated tests cover representative formats and malformed files. PDF text/results are retained for persistence, so memory use is not constant for very large files. |
| 2. AI extraction | Implemented; provider not live-tested | `extractor.py` defines structured fields, schema validation, source grounding, prompt-injection delimiters, and deterministic fallback. Current automated suite runs without external LLM credentials; live Gemini behavior remains deployment-specific. Gemini is the only supported external LLM provider. |
| 3. Validation | Verified by tests | `validator.py` checks missing/invalid fields, arithmetic, duplicates, and cross-document discrepancies. OCR confidence can require review. |
| 4. Backend API | Verified by tests | `main.py` exposes upload, listing/detail/status, search, corrections, reprocessing, deletion, analytics, and cross-verification. OCR/extraction run in a bounded in-process worker pool with startup recovery. |
| 5. Database and search | Implemented with scale limits | SQLAlchemy models persist document metadata, page text, structured fields, errors, history, and embeddings. Keyword and semantic/hybrid search exist. Embedding ranking is process-local; Redis and pgvector are not wired into runtime. |
| 6. Frontend | Build verified | Next.js provides dashboard, batch upload, document inspector, semantic search, and cross-verification routes. The viewport-locked desktop shell keeps the sidebar visible while the main pane scrolls; narrow layouts use a toggleable navigation drawer. The account panel is in the sidebar/drawer and uses the existing Supabase sign-out flow. Full interactive browser/viewport testing was not part of this audit run. |
| 7. Testing and evaluation | Verified locally | Backend suite: 15 passed. The synthetic benchmark reports 87.5% field accuracy, 75.0% exact match, 100% valid-fixture success, and 100% catch rate for intentionally invalid fixtures. See `EVALUATION_REPORT.md`. |

## Repository inventory

- **Frontend:** `frontend/src/app` (dashboard and workflow routes, global CSS), `frontend/src/components` (auth gate), `frontend/src/lib` (API/Supabase clients), and Next.js/TypeScript/package configuration.
- **Backend:** `backend/app` (FastAPI routes, configuration, SQLAlchemy database/models/schemas, parser, extractor, validator, search, and worker pipeline), `backend/tests`, `backend/evaluate.py`, requirements, and Dockerfile.
- **Deployment:** root `docker-compose.yml`, frontend/backend Dockerfiles.
- **Documentation:** `README.md`, `docs/ARCHITECTURE.md`, `docs/AI_PROMPTS.md`, `AUDIT_REPORT.md`, and `EVALUATION_REPORT.md`.

## Frontend theme update

The shared stylesheet defines responsive type/color tokens, dark-by-default and light themes, logo-colored aurora mesh, glass surfaces, button interaction states, visible focus rings, reduced-motion handling, and translucent sticky headers. The app shell is constrained to `100dvh`, with independent main-pane scrolling and thin scrollbars. Desktop navigation remains visible and can collapse to a persistent local icon rail; its logo stays at the top while navigation scrolls. Small viewports use a slide-over drawer. The sidebar account area shows Supabase profile name, generated initials, email, and sign-out; sign-out clears the password and presents a brief animated thank-you screen before login. Profile names are kept in Supabase Auth metadata (`full_name`), so the API schema and database tables need no user-name migration. Dashboard file-type filters use accessible format-specific icons and preserve click-to-filter behavior.

Dashboard upload summary cards now use larger Inter headings with responsive sizing and tighter tracking. File-type chips filter the document list; recent-upload rows link to document inspection and show processing-state badges. The selected format is passed through the frontend API client to the existing owner-scoped search route.

## Verification performed

- `cd backend; .\.venv-runtime\Scripts\python.exe -m pytest tests -q`: **15 passed**, with 3 upstream deprecation/future warnings.
- `cd frontend; npm run lint`: **successful** using the newly configured ESLint CLI.
- `cd frontend; npm run build`: **successful**, all five app routes generated.
- `cd backend; .\.venv-runtime\Scripts\python.exe evaluate.py`: **successful**, 15 fixture files evaluated; this run averaged 1,754.83 ms with 5,343.54 ms P95. Exact metrics are in `EVALUATION_REPORT.md`.
- `cd frontend; npm audit --omit=dev --audit-level=moderate`: **0 production dependency vulnerabilities**. npm reports moderate issues in development dependencies; no forced major framework upgrade was applied.

## Known limits and remaining manual checks

- External Gemini calls require a user-provided credential and were not exercised here. OpenAI is not supported by the current implementation.
- Jobs use a local thread pool; multiple backend replicas do not share a durable queue or coordinate jobs. Redis is available in Compose but unused by the worker.
- Semantic vector ranking is process-local, not a distributed vector database.
- PDF pages are processed in bounded batches, but extracted page content is retained in memory and the database; very large documents still consume memory/storage proportional to their content.
- The evaluation set is generated and small. Collect a representative labeled corpus before treating its scores as production quality metrics.
- No recorded walkthrough video is included in the repository; record one manually if required for submission.
- No production deployment, browser console audit, or responsive-device click-through is claimed by these build and test commands.
