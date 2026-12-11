# PaperPulse Principal QA & AI Systems Audit

**Audit date:** 2026-12-11  
**Scope:** Repository source, project documentation, existing automated tests, regenerated synthetic benchmark, and frontend production build. No live LLM credentials, production deployment, browser/device farm, or load-test environment was available. Status describes evidence in this checkout, not production certification.

## Executive assessment

PaperPulse implements the requested end-to-end invoice workflow and has a useful deterministic fallback, validation engine, owner-scoped APIs, frontend, and synthetic benchmark. It is suitable as a local/demo application. It is **not yet a production-scale service for thousands of documents daily**: the worker queue is in-process and non-durable, semantic search is process-local and scans/ranks all matching documents, 1,000-page processing is not benchmarked, and there is no production load/security test evidence.

During this audit, ambiguous numeric dates were found to be silently interpreted as day-first, and provider grounding did not check dates, currency, or line items. Those paths now return/retain only source-grounded values, with new regression assertions. The batch-upload UI also claimed 250 MB per file and up to 100 files despite the API defaulting to 100 MB and not enforcing a count limit; the claim is corrected.

## Tasks 1–7 status

| Task | Status | Evidence and gaps |
|---|---|---|
| 1. Document ingestion and OCR | **Partial** | Digital/scanned PDF, common image formats (including multi-frame TIFF), XLSX/XLS/CSV, DOCX/TXT parsers exist. Multi-file multipart upload streams with a configured 100 MB default limit. Tests cover representative parsers and corrupt/empty inputs. Synthetic benchmark success is 12/12; field accuracy across variants is 87.5%. No labeled real-world OCR corpus, exact 1,000-page run, memory ceiling test, zip-bomb/image-dimension limits, or upload count limit was verified. PDF text is retained, so memory/storage scale with extracted content. |
| 2. AI extraction and anti-hallucination | **Partial** | Schema-checked Google Gemini and deterministic fallback support the requested invoice fields. Missing deterministic fields remain null; provider output has grounding checks. This audit added grounding checks for normalized dates, currency and line-item description/amounts, and made ambiguous numeric dates null. Gemini was not live-tested; line-item numeric grounding only establishes that values occur somewhere in the source, not that each value belongs to that specific row. |
| 3. Financial and cross-document validation | **Pass (core), Partial (coverage)** | Required fields, date format, negative amounts, line-item math, subtotal/total math, duplicates, and cross-document comparisons are implemented. Tests cover arithmetic and discrepancies. Duplicate checks require completed records and matching invoice number/supplier, scoped by owner. Broader currency conversion, tolerance/rounding cases, same invoice with variant supplier spelling, and exhaustive cross-format rule matrices need tests. |
| 4. Backend API and async queue | **Partial** | Health, stats, upload, listing/search, detail/status, corrections, single/bulk reprocess, delete and cross-verify routes exist; API workflow and ownership tests pass. OCR/extraction are submitted to a bounded `ThreadPoolExecutor`, so HTTP upload returns before processing. Jobs are not durable/distributed: process crash can lose queued work, and multiple replicas do not coordinate. Redis in Compose is unused. Queue saturation/backpressure, cancellation, idempotency, and concurrent stress are untested. |
| 5. Database and hybrid search | **Partial** | SQLAlchemy schema stores metadata, text/pages, structured values, issues, history, and embedding blobs; schema diagram is present. Keyword, field filters and hybrid/semantic modes exist. Semantic search uses a process-local NumPy matrix; candidates are loaded in full and ranked in Python, while missing vectors may be loaded from DB. This has linear memory/compute costs and inconsistent results across replicas/restarts until vectors reload. No pgvector index is used despite Compose image. Search relevance is only tested with small examples. |
| 6. Frontend workflow and UX | **Partial** | Next.js includes multi-file upload, status polling, search/filter, selectable documents, inspector tabs, validation review, manual corrections, and cross-verification. The shared viewport shell keeps the desktop sidebar visible while the main pane scrolls independently; mobile navigation uses an accessible drawer and account/sign-out section. Global CSS tokens and consistent button states are in place. Production build passes. Polling is periodic, not push-based. Batch upload has no implemented drag/drop despite visual copy and does not enforce a configurable per-request file-count limit. No automated browser tests, full accessibility audit, viewport matrix, or authenticated production API session was evidenced. |
| 7. Tests, benchmarks and security | **Partial** | Current backend suite: **15 passed**. On 2026-12-12 the benchmark ran **15 synthetic files; 12/12 valid succeeded; 3/3 intentionally invalid files were caught; 87.5% field accuracy (84/96); 75% exact match (9/12); 1,754.83 ms mean and 5,343.54 ms P95**, deterministic mode. These do not establish production accuracy/throughput. Security controls include upload size/extension/MIME checks, filename sanitization, optional API key, Supabase Auth token verification, owner scoping, and error path redaction. No penetration test, rate limit, malware scan, content-signature verification, abuse test, or secret rotation audit was run. |

### Interpretation of failure rate

The benchmark's **observed file failure rate is 20% (3/15)** because it intentionally includes three corrupt/empty files. These are expected rejection cases. Unexpected failure rate for valid fixtures is **0/12 (0%)**; invalid-fixture catch rate is **3/3 (100%)**. Do not present the 20% as an operational outage rate or generalize the valid success rate beyond this small synthetic sample.

## Deliverables 1–9

| # | Deliverable | Status | Evidence / remaining work |
|---|---|---|---|
| 1 | Git repository with source | **Pass** | Repository contains backend, frontend, deployment, docs, and sample data. |
| 2 | README and setup instructions | **Pass** | Root `README.md` documents local setup, APIs, architecture limits, and tests. |
| 3 | Architecture diagram and DB schema | **Pass** | Mermaid architecture flow and entity relationship diagram in `docs/ARCHITECTURE.md`. |
| 4 | Working backend API and frontend | **Partial** | Backend API tests pass and Next.js production build succeeds. No deployment or full interactive browser-to-live-API smoke run was evidenced. |
| 5 | PDF, image, Excel, CSV pipelines | **Pass (formats), Partial (scale)** | Implemented and covered by generated/fixture tests. 1,000-page and large spreadsheet resource behavior remain unmeasured. |
| 6 | Automated tests and results | **Pass (current scope)** | `backend/tests/test_docintel.py`, 14 passing tests. Additions from this audit cover ambiguity and grounding. No frontend E2E suite. |
| 7 | Evaluation report with measured metrics | **Pass (fixture only)** | `EVALUATION_REPORT.md`, regenerated by `backend/evaluate.py`; synthetic-only limitations are explicit. |
| 8 | Recorded walkthrough | **Fail / missing** | No walkthrough video or recording artifact is present in the repository. Record and add a walkthrough before submission. |
| 9 | AI prompts and development disclosure | **Pass** | `docs/AI_PROMPTS.md` includes prompt and AI-assistance disclosure. |

## Bugs and risks found

1. **Ambiguous dates could be wrong:** `04/05/2026` was previously normalized as April 5 with a fixed day-first parser. It now returns null when both numeric components could represent month/day; tests retain unambiguous `15/04/2026` normalization.
2. **Incomplete LLM grounding:** dates, currency and line items were previously accepted without checking source text. These now receive source checks. Residual risk: numeric occurrence anywhere in the document is not a row-level association proof; line items should be anchored to parsed source rows or verified by a stronger deterministic matcher.
3. **Upload contract mismatch:** batch UI advertised 250 MB/file and 100 files, while backend defaults to 100 MB/file and has no file-count cap. The UI copy now matches the default size and no longer claims a count limit. A configurable frontend limit/count policy and tests should be added if the product requires one.
4. **Queue reliability/scaling:** in-memory thread pool has no persistence, cross-process coordination, queue metrics, or explicit saturation handling. Redis is configured but unused. Use a durable broker/worker system (Celery/RQ/Arq or equivalent) with retries, idempotent jobs, limits, dead-letter handling, and observability before production scaling.
5. **Search scales linearly:** semantic/hybrid search materializes all filtered documents and scores them in process memory. Add DB-level pagination/filtering and a persistent vector index (pgvector or managed vector service), plus retrieval quality and latency benchmarks.
6. **Upload defense-in-depth:** extension/MIME validation can be spoofed; parsing eventually rejects many malformed files but work is deferred and can consume resources. Add file signature checks, request/batch quotas, safe archive and image-dimension limits, malware scanning as required, and hostile-file tests. Production API key comparison uses ordinary equality; use constant-time comparison consistently if retaining this mechanism.
7. **No production proof:** no traffic profile, concurrent OCR test, 1,000-page memory test, recovery test across process kill, multi-replica test, browser compatibility run, or security assessment exists. These are blockers for claims of high-scale reliability/security.

## Fixes applied in this audit

- Changed ambiguous locale-dependent numeric date extraction to return null.
- Extended LLM output grounding to date, currency, and line-item description/numeric values.
- Added regression assertions for ambiguous/unambiguous dates and ungrounded date/currency/line-item values.
- Corrected batch upload UI copy to the server's 100 MB per-file default and removed the unsupported 100-file limit claim.
- Re-ran backend suite and synthetic benchmark; exact results are in the task status above and `EVALUATION_REPORT.md`.

## Verification commands

Run from `backend/`:

```powershell
.\myenv\Scripts\python.exe -m pytest tests -q
.\myenv\Scripts\python.exe evaluate.py
```

The current verification run completed **15 passed** with 3 upstream deprecation/future warnings. Frontend `npm run lint` and `npm run build` both passed; the production dependency audit reported no vulnerabilities. The benchmark completed successfully with current measurements in the evaluation report.

## Authentication updates

The login screen now links to Supabase Auth email password recovery. The reset callback enters a password-recovery mode, and a successful `auth.updateUser({ password })` changes the credential in Supabase Auth; the app has no separate password table or SQL migration. Sign-in shows a short thank-you animation before displaying the workspace, and the login form and workspace side panel display “© 2026 PaperPulse — Tansiv Jubayer. All rights reserved.” Verification requires a configured Supabase project and access to its configured email delivery, so the end-to-end email round trip should be smoke-tested on each deployment after adding that origin to Auth Redirect URLs.
