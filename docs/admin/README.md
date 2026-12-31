# Softlab Admin V1 — Architecture, Setup & API

Type `/admin` in the Softlab terminal or open `/admin` directly (`/admin` is omitted from guest `help` and autocomplete). The password form submits directly to the same-origin API. Admin and privacy routes load independently of the 3D room, webcam, and inference modules.

---

## Architecture & Security Model

- **Terminal integration**: Guest and administrator modes share the mounted Terminal window, language controls, and visual viewport handling. Entering `/admin` lazy-loads authentication and the dashboard; once verified, the window expands to `root@softlab:~#`.
- **Root prompt**: Allowed commands (`frontend/src/web/admin/commands.ts`) are `help`, `overview`, `visitors`, `live`, `sources`, `devices`, `rooms`, `tools`, `logs`, `availability`, `assistant`, `library`, `features`, `security`, `settings`, `refresh`, `clear`, `logout`, and `exit`. Unknown input is discarded.
- **Authorization**: Access requires BOTH:
  1. A verified password (local salted scrypt credential during native development, Supabase Auth password grant on hosted deployments), AND
  2. Membership in PostgreSQL table `softlab.admin_users(user_id)`.
- **Sessions & revocation**: On sign-in, the server generates a 256-bit random session token, stores its SHA-256 digest in `softlab.admin_sessions` with a 1-hour expiry, and sets an `HttpOnly; SameSite=Strict` cookie (`__Host-softlab_admin` in HTTPS production, `softlab_admin` on local HTTP). Signing out deletes the session row immediately. Administrators can also revoke other open sessions from `/admin/security`.
- **Live activity**: Shows active sessions (`ended = false`, `last_active >= now() - 120 seconds`) and up to 50 newest non-heartbeat events from the last 10 minutes, polling every 30 seconds while visible.
- **Database least privilege**: Schema `softlab` is revoked from `public` and all 9 tables enforce Row Level Security (`RLS`). The runtime role `softlab_app` inherits `softlab_backend`, which can read the allowlist, read/write session and analytics tables, delete `admin_sessions`, and update `system_settings(retention_days, controls, controls_revision)`. It **cannot** insert/modify `admin_users`, change `system_settings.dataset`, or execute `softlab.maintain()`.

---

## Local Development Setup

On Apple Silicon, install Node.js 24 and Homebrew PostgreSQL 16. From the repository root run:

```sh
brew install postgresql@16
npm ci
npm ci --prefix frontend
npm run dev
```

Open `http://127.0.0.1:5173`. Vite proxies `/api/` to Node on loopback port 4174. The launcher owns a separate PostgreSQL process and applies the checked-in SQL migrations transactionally. PostgreSQL listens on a private Unix socket accessible to the current macOS account. Ctrl+C closes all three services. An existing Homebrew service can run independently.

Local files live in `~/Library/Application Support/SoftLab` (0700). Set `SOFTLAB_DATA_DIR` to another private directory for an isolated instance. Keep the path short enough for a Unix socket. Set `SOFTLAB_PG_BIN` for a nonstandard PostgreSQL 16 installation. `PORT` and `API_PORT` override the frontend and API ports. Reuse the same browser origin to retain access to existing IndexedDB memory. Analytics uses the test dataset locally and honors `ANALYTICS_MODE=off`.

With the server running, use a second terminal in the repository root to provision a local administrator:

```sh
npm run admin:provision
```

Enter the email and password at the prompt, then open `/admin`. Provisioning an existing local identity rotates its password and revokes its sessions. Local signup is closed. Hosted provisioning uses the explicit `--cloud` argument and the hosted credentials described below.

### Backup and migration

Startup creates a separate native cluster. It leaves existing PostgreSQL services, old volumes, hosted accounts and environment files in place. A fresh installation has an empty admin allowlist. The native database preserves the application's PostgreSQL schema, RLS grants, reporting SQL and UUIDs. Its local credential table has a different format from Supabase Auth.

For a native backup, stop SoftLab with Ctrl+C and copy the complete private data directory to an access-controlled backup. Restore that copy into a **new** 0700 directory and start with `SOFTLAB_DATA_DIR` pointing there. Verify admin login and a representative report before adopting the restored copy.

To move historical data, use a consistent owner-level PostgreSQL archive from the previous environment (for an already accessible source: `pg_dump -Fc --file=softlab-source.dump` using the source connection in standard libpq environment variables). Protect the archive as credential-bearing data. Keep the source and its backup through acceptance. If only an offline volume exists, retain it and obtain a verified logical export separately before attempting a cutover.

1. Restore the archive into an isolated staging PostgreSQL cluster compatible with the source, including its roles and Auth schema. Check row counts, admin UUIDs and report totals against the source.
2. Initialize a **fresh** native destination. In a single owner transaction, create native identities for individually verified active administrators using their original UUIDs and newly enrolled local credentials. Check disablement, MFA requirements and revocations before enabling anyone. Accounts requiring hosted MFA must retain their hosted authentication policy. Keep a read-only archive of other identities.
3. Transfer the SoftLab settings, allowlist, audit, analytics, error and rollup data in foreign-key order. Preserve IDs and sequence positions. Start with fresh sessions and rate-limit buckets. Set the isolated destination dataset to `test`. Compare counts, settings revisions, sample reports and authorization decisions before switching the development data directory.
4. Keep existing clients on the previous source until verification succeeds. Roll back by selecting the prior data directory or environment. Browser IndexedDB needs no database conversion.

## Set up a Hosted Environment (Production / Staging)

See also the [Production Deployment Guide](../../devops/DEPLOYMENT.md) and [environment variable template](../../.env.example).

1. Use separate Supabase projects for **Production** and **Staging/Preview**. In **Authentication → Providers / Settings**, enable **Email/Password**, disable **Allow new users to sign up**, and keep **Anonymous sign-ins** disabled. Create confirmed administrator user(s) under **Authentication → Users** and copy their UUIDs.
2. Under **Integrations → Cron**, enable `pg_cron`. Run both migrations in order once as the database owner in **SQL Editor**:
   1. [`backend/supabase/migrations/20261203024451_admin_analytics.sql`](../../backend/supabase/migrations/20261203024451_admin_analytics.sql) — creates private schema `softlab`, 9 RLS-protected tables, indexes, `softlab_backend`, `softlab.maintain()`, and nightly cron schedule.
   2. [`backend/supabase/migrations/20261203081439_terminal_controls.sql`](../../backend/supabase/migrations/20261203081439_terminal_controls.sql) — adds `controls` JSONB + optimistic concurrency `controls_revision` to `softlab.system_settings`.
   Keep `softlab` excluded from Supabase Data API **Exposed schemas**.
3. Create the restricted database login, allowlist your admin UUID(s), and configure dataset mode (`'production'` in prod, `'test'` in staging/preview):
   ```sql
   create role softlab_app login in role softlab_backend;
   \password softlab_app

   insert into softlab.admin_users(user_id)
   values ('<confirmed Supabase Auth user UUID>');

   update softlab.system_settings
   set dataset = 'production' -- use 'test' in staging/preview DBs
   where singleton;
   ```
4. In Vercel (`vercel.json`), use repository root as **Root Directory** and Node.js `24.x`. The checked-in build installs root + `frontend/` dependencies and builds `frontend/dist`; the 10 files under `api/` (`api/admin/*`, `api/analytics/*`, `api/site/*`) run as Node Functions while SPA rewrites exclude `/api/*`. Set these server-side environment variables scoped to each environment (no `VITE_` secret or service-role key required):

   | Variable | Value |
   | --- | --- |
   | `DATABASE_URL` | Supabase transaction pooler URI using `softlab_app` and its URL-encoded password (`ssl` + transaction pooler compatible; 2 connections/instance, prepared statements disabled). |
   | `DATABASE_CA_PEM` | Optional PEM root CA if custom TLS validation is needed (`\n` supported). |
   | `SUPABASE_URL` | Project URL (`https://<project-ref>.supabase.co`, no trailing slash). |
   | `SUPABASE_PUBLISHABLE_KEY` | Publishable/anon key for this Auth project (server-side only). |
   | `APP_ORIGIN` | Exact origin without trailing slash (e.g., `https://softlab404.vercel.app`). Required for `POST` origin checks. |
   | `RATE_LIMIT_SECRET` | Random secret >= 32 characters (`openssl rand -hex 32`). |
   | `ANALYTICS_MODE` | `production` requires `VERCEL_ENV=production` and `dataset = 'production'`; `test` requires non-production and `dataset = 'test'`. Any other value disables ingestion. |
   | `ANALYTICS_CAMPAIGNS` | Optional comma-separated allowlist of public UTM slugs (`^[a-z0-9_-]{1,40}$`). |
   | `ANALYTICS_REFERRERS` | Optional comma-separated list of additional public referring domains beyond built-in platforms. |

   Enable Vercel **System Environment Variables** (`VERCEL` and `VERCEL_ENV`).
5. Verify the nightly retention schedule (`18:15 UTC` / `01:15 Asia/Ho_Chi_Minh`):
   ```sql
   select * from cron.job where jobname = 'softlab-retention';
   ```
   If `pg_cron` was enabled after running migrations, schedule it explicitly:
   ```sql
   select cron.schedule('softlab-retention','15 18 * * *','select softlab.maintain()');
   ```
6. After deployment, verify anonymous `GET /api/admin/report` returns HTTP `401` JSON, sign in via `/admin`, and test a **consented preview visit in an isolated test database**.

Platform references: [Supabase password authentication](https://supabase.com/docs/guides/auth/passwords), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [Supabase Cron](https://supabase.com/docs/guides/cron/quickstart), [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite), and [Vercel request metadata](https://vercel.com/docs/headers/request-headers).

---

## Managing Admin Access

- **Revoke an admin immediately** (`softlab.admin_sessions` cascades on delete):
  ```sql
  delete from softlab.admin_users where user_id = '<USER_UUID>';
  ```
- **Force logout without removing admin membership** (changing a Supabase Auth password alone does not invalidate existing app cookies):
  ```sql
  delete from softlab.admin_sessions where user_id = '<USER_UUID>';
  ```
- **Self-service session revocation**: Click **Revoke other sessions** in `/admin/security`.

---

## Terminal Management & Live Controls

Signed-in administrators can update live site configuration via `/admin/*`:
- **Availability (`/admin/availability`)**: Controls implemented room access (`node_01`). Unimplemented rooms (`node_02`) stay read-only and are rejected server-side (`400`) if targeted.
- **Features (`/admin/features`)**: Enables/disables each registered tool in `TOOL_REGISTRY` (`12` tools synchronized across Terminal, Room Hotspots, MonitorOS, and Mobile Dock).
- **Settings (`/admin/settings`)**: Configures raw analytics retention (`7`–`365` days), maintenance mode (pauses room entry while keeping guest Terminal and `/admin` available), and bilingual terminal notices.
- **Library (`/admin/library`)**: Controls publication status, bilingual titles, and learning notes for CV Library chapters (`chapter-<id>`). Unpublished chapter text is stripped from public payloads.
- **Assistant (`/admin/assistant`)**: Stores private bilingual draft instructions (`assistant`), excluded from `/api/site/config`. Provider usage, tokens, and costs remain unavailable until a backend LLM integration exists.

Public clients poll `/api/site/config` on entry, window focus, visibility change, and every 30 seconds. Every write to `POST /api/admin/control` requires a live admin session, matching `APP_ORIGIN`, and current `controls_revision` (`409` on stale concurrent write), recording `update_<key>` in `softlab.admin_audit_logs`.

---

## API Reference

All paths are same-origin. JSON responses carry `Cache-Control: private, no-store`. State-changing requests verify `Origin === APP_ORIGIN`. Unavailable backends return `503`; rate limits return `429`.

| Method & Path | Behavior |
| --- | --- |
| `GET /api/analytics/config` | Returns collection state and approved campaign/referrer vocabulary after consent check (honors `DNT: 1` / `Sec-GPC: 1`). |
| `POST /api/analytics/ingest` | Accepts `consent`, `session`, `visitor`, coarse `context`, and `1`–`24` events (max `16 KiB`). Returns `204` on success, duplicate event IDs, admin exclusion, or disabled collection; `400` on invalid payload. |
| `GET /api/site/config` | Public read-only configuration returning `{ revision, controls }` (switches, notice, published chapters; hides unpublished chapter bodies and private `assistant` draft). |
| `POST /api/admin/login` | Accepts `email` and `password` (max `2 KiB`). Sets a 1-hour opaque cookie after Supabase Auth + `softlab.admin_users` verification. Rate-limited (`8` attempts/10 min per IP, `12`/10 min per normalized email). |
| `GET /api/admin/session` | Returns expiry and environment metadata for the active session, or `401`. |
| `GET /api/admin/report` | Returns report data (`overview`, `live`, `visitors`, `sources`, `geography`, `devices`, `rooms`, `tools`, `terminal`, `journey`, `errors`, `settings`, `security`). Supports `period=today\|yesterday\|7\|30\|90\|custom` with inclusive `from`/`to` (`<= 366` days) in `Asia/Ho_Chi_Minh`. |
| `GET /api/admin/export` | Downloads formula-safe CSV for `overview`, `devices`, `sources`, `rooms`, `tools`, or `errors`. Audited (`export_<report>`). |
| `POST /api/admin/settings` | Updates `retention_days` (`7`–`365`) or revokes other open admin sessions. Audited. |
| `GET /api/admin/control` | Returns full control document (`revision`, `controls`, metadata) to an authenticated administrator. |
| `POST /api/admin/control` | Atomically patches a single control key with optimistic locking (`revision`) and logs `update_<key>`. |
| `POST /api/admin/logout` | Deletes current session row and clears cookie. Audited. |

---

## Database Schema (`softlab`)

| Table | Contents & Lifecycle |
| --- | --- |
| `analytics_sessions` | Random session & visitor UUIDs, start/last-active `timestamptz`, `ended` flag, coarse attribution/device/country/viewport/language fields. |
| `analytics_events` | UUID PK, session FK (`on delete cascade`), allowlisted category `name`, bounded `detail` & `duration_ms`, client `occurred_at`, server `received_at`. Unique `session_start` per session. |
| `application_errors` | Error category indexed per `event_id`; cascades on raw purge. |
| `analytics_daily_rollups` | Civil-day totals (`Asia/Ho_Chi_Minh`) for sessions, unique daily visitors, `page_view`s, and errors; retained for 730 days. |
| `admin_users` | Allowlisted Supabase Auth `user_id` FK (`on delete cascade`). |
| `admin_sessions` | SHA-256 cookie digest, `user_id` FK (`on delete cascade`), `expires_at`. |
| `admin_audit_logs` | Login, denial, logout, provisioning, settings/control updates, revocations, and CSV exports; retained for 1 year. |
| `system_settings` | Singleton (`dataset`, `retention_days`, `controls`, `controls_revision`). |
| `request_limits` | PostgreSQL-backed HMAC counters with expiration for ingestion and login throttling. |

Related documents: [Analytics & Event Definitions](analytics.md) · [Verification Report](verification.md) · [Production Deployment Guide](../../devops/DEPLOYMENT.md)
