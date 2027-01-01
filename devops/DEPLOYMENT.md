# Softlab Production Deployment Guide (Vercel + Supabase)

## Overview

Softlab runs as:
- **Static Vite SPA** built from `frontend/` into `frontend/dist` (public 3D Workspace, `/privacy`, `/admin`).
- **Node.js Serverless Functions** under `api/` (`api/admin/*.js`, `api/analytics/*.js` — 8 lightweight entrypoints backed by `backend/handler.mjs`).
- **Managed PostgreSQL + Supabase Auth** with private schema `softlab`, RLS enabled, and nightly `pg_cron` retention rollups.

---

## 1. Repository & Build Settings (Vercel)

Configured in `vercel.json`:
- **Root Directory**: Repository root (`.`)
- **Node.js Version**: `24.x` (`package.json` `"engines": { "node": "24.x" }`)
- **Install Command**: `npm ci && cd frontend && npm ci`
- **Build Command**: `cd frontend && npm run build`
- **Output Directory**: `frontend/dist`
- **Function Region**: `icn1` (Seoul), next to the Supabase database (`ap-northeast-2`). An admin sign-in makes over ten round trips to it, so move both together.
- **SPA Routing**: Rewrites exclude `/api/*`, `/assets/*`, `/hand-vision/*`, and `/favicon.svg` so `/admin/*` and `/privacy` load the SPA cleanly while `/api/*` reaches Node Serverless Functions.
- **Caching**: a build puts each 3D model and the hand-tracking files under a folder named after their content (`/models/<hash>/…`, `/hand-vision/<hash>/…`), so browsers keep them for a year and still get a changed file at once.
- **Security Headers**: `/admin/:path*` includes `X-Robots-Tag: noindex, nofollow`, `Content-Security-Policy: frame-ancestors 'none'; form-action 'self'; base-uri 'self'; object-src 'none'`, and `Referrer-Policy: no-referrer`.

---

## 2. Environment Variables (Server-Side Only)

Configure in Vercel **Project → Settings → Environment Variables**, strictly scoped between **Preview** and **Production**. **Never** prefix any secret with `VITE_` or expose database credentials to the browser bundle.

See `.env.example` for the full template:

| Variable | Production Value | Preview / Staging Value |
| --- | --- | --- |
| `DATABASE_URL` | Supabase transaction pooler URI (`postgres://softlab_app:<pw>@...pooler.supabase.com:6543/postgres`) | Dedicated isolated staging DB URI |
| `DATABASE_CA_PEM` | Optional root CA PEM if custom TLS verification is needed (`\n` supported) | Same or empty if standard CA |
| `SUPABASE_URL` | `https://<prod-ref>.supabase.co` | `https://<staging-ref>.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | Production Supabase publishable/anon key | Staging publishable/anon key |
| `APP_ORIGIN` | `https://softlab404.vercel.app` (exact scheme + host, no trailing slash) | Exact preview origin |
| `RATE_LIMIT_SECRET` | Random >=32 char secret (`openssl rand -hex 32`) | Independent random secret |
| `ANALYTICS_MODE` | `production` | `test` or `off` |
| `ANALYTICS_CAMPAIGNS` | Optional comma-separated approved UTM tags | Optional |
| `ANALYTICS_REFERRERS` | Optional comma-separated approved extra referrer domains | Optional |

Also enable Vercel **System Environment Variables** (`VERCEL` and `VERCEL_ENV`).

---

## 3. Database & Auth Checklist Before Cutover

1. Apply `backend/supabase/migrations/20261203024451_admin_analytics.sql` followed by `backend/supabase/migrations/20261203081439_terminal_controls.sql` in production Supabase SQL Editor.
2. Confirm `pg_cron` scheduled `softlab-retention` (`15 18 * * *`, running `select softlab.maintain()`).
3. Verify `softlab_app` role exists (`in role softlab_backend`) and has a strong password.
4. Confirm `softlab.system_settings.dataset = 'production'` in the production database (and `'test'` in staging).
5. Confirm `softlab.admin_users` contains your production Supabase Auth administrator UUID(s), and **Allow new users to sign up** is OFF in Supabase Auth.
6. Verify `softlab` schema is **not** listed in Supabase Data API exposed schemas.

---

## 4. Rate Limiting, Session & Retention Safeguards

- **Rate limiting**: PostgreSQL-backed HMAC counters (`softlab.request_limits`) cap analytics ingestion (90 batches/min per IP) and login attempts (8/10 min per IP, 12/10 min per normalized account), returning HTTP `429` with `Retry-After`.
- **Origin enforcement**: All `POST` endpoints check `req.headers.origin === process.env.APP_ORIGIN`.
- **Session lifecycle**: 1-hour expiry, opaque cookie digest verification on every `/api/admin/*` request, immediate DB deletion on sign-out or `Revoke other sessions`, and cascade deletion if an admin is removed from `softlab.admin_users`.
- **Retention**: Nightly cron moves finished Ho Chi Minh civil days into `softlab.analytics_daily_rollups` (730 days) and purges expired `analytics_sessions`, `analytics_events`, `application_errors`, `request_limits`, `admin_sessions`, and >1-year `admin_audit_logs`.

---

## 5. Post-Deploy Verification

1. `curl -i https://softlab404.vercel.app/api/admin/report` → expect HTTP `401` JSON `{"error":"Sign in required"}`.
2. Visit `/privacy` → opt in → open `/` → enter Workspace → open a tool → verify analytics ingest returns HTTP `204`.
3. Sign in at `/admin` → confirm `/admin/overview` and `/admin/live` reflect the visit in `Asia/Ho_Chi_Minh`.
4. Download CSV export → sign out → confirm previously captured cookie returns HTTP `401`.
