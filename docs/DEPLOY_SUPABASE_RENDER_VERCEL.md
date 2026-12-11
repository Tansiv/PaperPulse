# Free Demo Deployment: Supabase + Render + Vercel

This guide deploys the current PaperPulse code as a **free-tier demo**. Provider limits and dashboard labels change; verify the linked plan pages before depending on them. Free hosting is not a durability or uptime guarantee.

## Before you start: what this repository supports

- The Next.js frontend deploys to Vercel from `frontend/`.
- The FastAPI API deploys to Render from `backend/` using its Dockerfile and `requirements.txt`.
- SQLAlchemy supports PostgreSQL, so Supabase Postgres can hold metadata, extracted values, page text, history, validation issues, and embedding blobs.
- **Supabase Storage is not integrated.** The API stores original uploads under `backend/data/uploads` on local disk. Render Free filesystems are ephemeral; originals may disappear on restart/redeploy. To retain originals you must implement Supabase Storage support in the backend or choose a host plan with persistent storage. A bucket and environment variable alone will not enable it.
- **Production authentication has no frontend sign-in screen/token entry.** The API requires `USER_TOKENS` in production, but the UI cannot establish a user session by itself. For the click-through demo, use the authenticated API from scripts or implement an auth flow first. Do not expose a production API without authentication.
- The job queue and semantic index are process-local. Render Free sleeps after idle time, and jobs/vector state do not coordinate across instances. Use only for a low-traffic demo.
- Compose includes Redis and pgvector, but this app does not use either. No Postgres extension is needed for the current schema/search implementation.

### Architecture

```mermaid
flowchart LR
  B[Browser] --> V[Vercel Next.js]
  V -->|NEXT_PUBLIC_API_URL| R[Render FastAPI]
  R -->|TLS PostgreSQL connection| S[(Supabase Postgres)]
  R -->|Current local file path| D[Ephemeral Render disk]
```

## Free-tier expectations

- Render Free web services sleep after 15 minutes without inbound traffic and may take time to wake. Their filesystem is ephemeral. [Render free services](https://render.com/docs/free) · [Render FAQ](https://render.com/docs/faq)
- Supabase Free has quotas and inactivity/pausing behavior that can change. Review current [billing and plan limits](https://supabase.com/docs/guides/platform/billing-on-supabase).
- Vercel Hobby is free within its usage limits and intended for personal, non-commercial use. Review [Hobby plan details](https://vercel.com/docs/plans/hobby).
- OCR and embedding model loads can be memory and CPU intensive; free instance limits may be insufficient for large scans. Do not benchmark 1,000-page files on the free demo instance.

## Step 0 — Prepare GitHub

1. Make sure the project is pushed to a GitHub repository Render and Vercel can access.
2. Confirm `backend/Dockerfile`, `backend/requirements.txt`, `frontend/package.json`, and `backend/.env.example` are committed.
3. Never commit `backend/.env`, API keys, database passwords, bearer tokens, or uploaded customer documents. `.env` is ignored by Git.

## Step 1 — Create Supabase Postgres

1. Go to [supabase.com](https://supabase.com/) and sign in.
2. Click **New project**. Choose/create an organization, enter a project name such as `paperpulse-demo`, choose a region near Render, and generate a strong database password. Save the password securely.
3. Wait for project setup to finish.
4. Open **Project Settings → Database → Connection string**. Select the URI/connection-string view. Use the pooler connection if offered for hosted application connections; otherwise use the direct connection.
5. Copy the URI and adapt it for this project's psycopg driver. It must begin `postgresql+psycopg://` (not plain `postgres://`). Include TLS, typically `?sslmode=require`. Example shape only:

   ```text
   postgresql+psycopg://postgres.<PROJECT_REF>:<URL_ENCODED_PASSWORD>@<SUPABASE_DB_HOST>:<PORT>/postgres?sslmode=require
   ```

   Use the host, port, username, and password shown in your Supabase project. URL-encode special characters in the password. Do not paste credentials into README, source, or chat.
6. **Extensions:** no extension is required for the current code. Do not enable pgvector expecting it to activate semantic search; current code stores vectors as database blobs and ranks them in process memory.
7. **Schema:** the application runs SQLAlchemy `create_all()` and lightweight startup column adjustments when it starts. There is no executable SQL schema/migration file to run in the Supabase SQL editor. The schema diagram is in [ARCHITECTURE.md](ARCHITECTURE.md). For production evolution, add versioned migrations (for example Alembic) rather than relying on startup alterations.
8. **Storage:** creating a Supabase Storage bucket is optional but currently has no effect; the backend has no bucket integration. Do not treat this step as completed until backend storage upload, download, and delete operations are implemented and tested.

## Step 2 — Create the Render API

1. Open [render.com](https://render.com/) and sign in with GitHub.
2. Click **New + → Web Service** and connect the repository containing PaperPulse.
3. Select the repository and configure:
   - **Name:** `paperpulse-api`
   - **Root Directory:** `backend`
   - **Runtime:** Docker
   - **Dockerfile Path:** `./Dockerfile` (relative to the root directory)
   - **Instance:** Free for demo only
4. In **Environment Variables**, add:

   | Key | Demo value |
   |---|---|
   | `ENVIRONMENT` | `production` |
   | `DATABASE_URL` | Supabase URI from Step 1, with `postgresql+psycopg://` and `sslmode=require` |
   | `CORS_ORIGINS` | `[]` for initial boot; update after Vercel deploy to the exact site origin, e.g. `["https://paperpulse-demo.vercel.app"]` |
   | `LLM_PROVIDER` | `none` for deterministic extraction without external AI credentials |
   | `MAX_FILE_SIZE_MB` | `20` for a small demo; current default is 100 MB but host/proxy limits may be lower |
   | `MAX_WORKERS` | `1` to reduce free-instance resource pressure |
   | `PDF_PAGE_BATCH_SIZE` | `5` to reduce memory pressure |
   | `OCR_DPI` | `150` to reduce raster memory |
   | `USER_TOKENS` | A JSON map like `{"<LONG_RANDOM_TOKEN>":"demo-user"}` |
   | `API_KEY` | Leave empty for this frontend; frontend code does not add `X-API-Key` |
   | `GEMINI_API_KEY` | Leave empty when `LLM_PROVIDER=none` |
   | `OPENAI_API_KEY` | Leave empty when `LLM_PROVIDER=none` |

   Generate a random token locally, for example with PowerShell:

   ```powershell
   [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
   ```

   Put that token as the JSON key in `USER_TOKENS`. This enables API bearer auth, but remember the current UI has no sign-in/token setup, so a live browser workflow requires an auth UI or a properly secured proxy.
5. Click **Create Web Service**. Wait for the image build and deploy.
6. Copy the Render URL, e.g. `https://paperpulse-api.onrender.com`.
7. Open `https://<your-render-host>/api/health`. It should return a JSON object with `status: "ok"`. A free service may take time to wake.
8. If startup logs show a bind/port health-check failure, configure Render's start command as `uvicorn app.main:app --host 0.0.0.0 --port $PORT`. The Dockerfile currently starts on port 8000; Render usually detects this, but use its assigned `$PORT` if needed.

## Step 3 — Deploy the Vercel frontend

1. Open [vercel.com](https://vercel.com/) and sign in with GitHub.
2. Click **Add New → Project**, then import the PaperPulse repository.
3. Set **Root Directory** to `frontend` and confirm Next.js is detected.
4. Under **Environment Variables**, add:

   ```text
   NEXT_PUBLIC_API_URL=https://<your-render-host>
   ```

   Do not add a trailing slash. Add it to Production (and Preview only if you want preview deployments to use the same demo API).
5. Click **Deploy** and wait for build completion.
6. Copy the production domain, such as `https://paperpulse-demo.vercel.app`.

## Step 4 — Set exact CORS origin

1. Return to Render → `paperpulse-api` → **Environment**.
2. Set `CORS_ORIGINS` to a JSON list containing the exact Vercel origin, no path or trailing slash:

   ```text
   ["https://paperpulse-demo.vercel.app"]
   ```

   If using a custom domain, add its exact `https://` origin too. Avoid `*` for a credentialed app.
3. Save changes and wait for Render to redeploy.
4. Ensure Vercel's `NEXT_PUBLIC_API_URL` points to the same Render service URL. If changed, trigger a Vercel redeploy because this value is embedded at build time.

## Step 5 — Live smoke test

1. Test health: open the Render `/api/health` URL and confirm `status` is `ok`.
2. Test production auth from PowerShell (replace values locally; do not publish the token):

   ```powershell
   $headers = @{ Authorization = "Bearer YOUR_USER_TOKEN" }
   Invoke-RestMethod -Headers $headers -Uri "https://YOUR-RENDER-HOST/api/stats"
   ```

3. Open the Vercel frontend. Check browser Developer Tools → **Network**; API requests should go to the Render hostname.
4. **Upload caveat:** current browser sends no bearer token. With `ENVIRONMENT=production` and `USER_TOKENS` set, protected UI API requests will fail until login/token entry or a secure auth proxy is implemented. Do not disable production auth on a public service just to make the UI appear to work.
5. Once auth wiring exists, upload a small non-sensitive PDF, poll `/api/documents/{id}/status`, inspect `/api/documents/{id}`, then test search, corrections, deletion, and cross-verification with a second document sharing its invoice number.
6. Check Render logs and Supabase database tables. Restart/redeploy Render and check uploaded source files: they may be lost on free ephemeral disk. That confirms the need for Storage integration/persistent disk for durable files.
7. Record actual deployed URLs only after all smoke tests pass. Add them to README under a **Live demo** section; do not commit sample credentials.

## Common failures

| Symptom | Check |
|---|---|
| Render cannot connect to database | Supabase URI host/port, URL-encoded password, `postgresql+psycopg://` driver prefix, `sslmode=require` |
| API returns 503 in production | `USER_TOKENS` missing or invalid JSON; production mode fails closed without user auth configuration |
| Browser reports CORS failure | `CORS_ORIGINS` must exactly match Vercel origin; save and wait for Render redeploy |
| Vercel calls localhost | `NEXT_PUBLIC_API_URL` missing/wrong at build; set it and redeploy |
| First API request is slow | Render free service may have slept; OCR/model initialization also costs time |
| Uploaded original disappears | Expected on ephemeral storage; Supabase Storage is not yet integrated |
| Search differs between restarts/instances | Vector ranking is process-local; not a distributed vector service |

## Links and plan caveats

- [Render free services](https://render.com/docs/free) and [Render FAQ](https://render.com/docs/faq)
- [Supabase billing and quotas](https://supabase.com/docs/guides/platform/billing-on-supabase)
- [Vercel Hobby plan](https://vercel.com/docs/plans/hobby)

Recheck current terms before relying on free quotas, inactivity policies, or commercial-use eligibility. For persistent uploads, distributed workers, multi-instance search, and reliable production operations, expect code changes and potentially paid resources.
