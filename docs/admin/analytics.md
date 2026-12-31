# Analytics Definitions & Event Contract

Softlab collects **opt-in, zero-PII visitor analytics** across the public Terminal, 3D spatial reconstruction, Workspace rooms, interactive tools, and technical reliability.

---

## Overview & Privacy Guarantees

- **Consent-first (`frontend/src/web/analytics/privacy.ts`)**: Collection is disabled by default (`localStorage['softlab.analytics.consent'] !== 'yes'`). Visitors can opt in or withdraw consent anytime at `/privacy` (linked from the terminal footer). Opening Privacy and clicking **Return to Softlab** preserves initial landing/campaign attribution when collection begins.
- **DNT / GPC honored on client and server**: Requests carrying `Sec-GPC: 1` or `DNT: 1` override stored consent, disable `/api/analytics/config`, and are discarded (`204`) by `/api/analytics/ingest`.
- **Admin, dev & non-production isolation**:
  - Requests carrying an admin session cookie (`softlab_admin` / `__Host-softlab_admin`) are excluded from visitor analytics.
  - `/admin` routes never initialize the public tracker and end any active public session (`frontend/src/web/analytics/client.ts`).
  - Production ingestion requires BOTH `VERCEL_ENV=production`, `ANALYTICS_MODE=production`, AND `softlab.system_settings.dataset = 'production'`. Non-production runtimes can only ingest into isolated `'test'` databases (`ANALYTICS_MODE=test`).
- **Zero PII**: Raw IPs, full User-Agent strings, query strings, typed terminal arguments, passwords, camera frames, and hand landmarks are never collected or stored.

---

## Visitor & Session Lifecycle (`frontend/src/web/analytics/client.ts`)

| Concept | Behavior |
| --- | --- |
| **Visitor ID** | Random UUIDv4 persisted in `localStorage['softlab.analytics.visitor']` only after consent. Coordinated with `navigator.locks` so simultaneous initial tabs share one visitor ID. Independent browser profiles count separately; clearing storage resets the estimate. |
| **Session ID** | Random UUIDv4 stored per-tab in `sessionStorage['softlab.analytics.session']`. Refreshing within 30 minutes preserves the session; returning after 30+ minutes of inactivity starts a fresh session. Separate tabs count as separate sessions. |
| **Batched Transport** | In-memory queue only (max 96 events, flushed in batches up to 24, never persisted to disk; uses `keepalive: true` + no-referrer policy on departure). Runs outside animation/inference loops. |
| **Validation & Idempotency** | Each event carries a random UUID `id`, occurrence timestamp `at` (validated within +/-30 minutes of server receipt), allowlisted `name`, and optional category/duration (`duration` only on `tool_closed`, `room_exited`, `transition_completed`, bounded `0`–`86,400,000 ms`). Retried event IDs do not inflate counts. |
| **Heartbeats & Live Activity** | Visible tabs emit `heartbeat` every 45 seconds; hidden tabs stop the timer and flush pending activity. Live Activity shows sessions with `ended = false` and `last_active >= now() - 120 seconds`. |

---

## Strictly Allowlisted Event Vocabulary (`frontend/src/shared/analyticsSpec.ts`)

Every event name, detail category, and duration is validated on both client and server (`backend/validation.mjs`) against `ROOM_REGISTRY`, `TOOL_REGISTRY`, `TOP_LEVEL_COMMANDS`, and fixed category enums. Unknown fields or strings return HTTP `400`.

| Group | Events | Recorded Detail / Rules |
| --- | --- | --- |
| **Website** | `session_start`, `page_view`, `session_end`, `heartbeat` | Visibility and navigation lifecycle. Unique `session_start` enforced per session. |
| **Terminal** | `terminal_ready`, `terminal_command`, `command_not_found`, `room_selector_open` | `terminal_command` accepts only `TOP_LEVEL_COMMANDS` (no arguments; `/admin` excluded). `command_not_found` counts unknown inputs without typed text. |
| **Rooms** | `room_enter_requested`, `room_entered`, `room_exited`, `transition_started`, `transition_completed`, `transition_skipped`, `transition_failed` | `ROOM_REGISTRY` IDs (`node_01`, `node_02`). `transition_completed` and `room_exited` include observed elapsed `duration_ms`. |
| **Tools** | `tool_opened`, `tool_closed`, `tool_used`, `library_chapter_opened`, `vehicle_viewer_opened` | `TOOL_REGISTRY` IDs (`vision_workspace`, `cv_library`, `dev_terminal`, `vehicle_vision`, `porsche_gallery`, `music_player`, `clock_panel`, `lighting_panel`, `changelog`, `coffee_break`, `hidden_archive`, `jersey_display`), 11 CV chapter IDs, or `vehicle_vision`. `tool_closed` includes elapsed `duration_ms`; `tool_used` logs explicit control interactions. |
| **Camera** | `camera_permission_granted`, `camera_permission_denied`, `camera_started`, `camera_stopped`, `camera_error`, `effect_selected` | Discrete camera lifecycle outcomes plus manually toggled `effect_selected` (`skeleton`, `heart`, `portal`, `cube`, `tracking` — never gesture-inferred output). |
| **Preferences** | `language_changed`, `lighting_changed`, `mobile_dock_used` | Language (`en`, `vi`), lighting control/preset (`auto`, `day`, `night`, `morning`, `sunset`, `lamp`, `bar`, `brightness`, `warmth`), or dock target (`TOOL_REGISTRY` ID or `focus`). |
| **Errors** | `application_error`, `asset_load_failed`, `webgl_error`, `room_load_failed` | Fixed error category only (also indexed in `softlab.application_errors`). No exception message, stack trace, URL, or recognition payload. |

---

## Attribution & Environment Classification

- **Referrers**: Client normalizes `document.referrer` hostname before transmission. Known platforms (`instagram.com`, `facebook.com`, `fb.com`, `tiktok.com`, `google.com`, `google.com.vn`, `github.com`, plus domains configured in `ANALYTICS_REFERRERS`) collapse to platform/domain labels; other external domains map to `"Other websites"`; missing or same-origin referrers become `"Direct or unknown"` for source and `"Unknown"` for referrer.
- **Campaigns**: Approved `utm_source` / `utm_medium` / `utm_campaign` values matching built-in allowlists or `ANALYTICS_CAMPAIGNS` (`^[a-z0-9_-]{1,40}$`) are retained; approved UTM source takes precedence over referrer attribution.
- **Devices & Country**: Request `User-Agent` reduces to coarse `device` (`Desktop`, `Mobile`, `Tablet`, `Unknown`), `os`, `browser`, and `in_app` (`Instagram`, `Facebook`, `TikTok`, `Unknown`). Country accepts `x-vercel-ip-country` (`^[A-Z]{2}$`) only when `VERCEL=1`; local runtimes report `"Unknown"`. No GPS permission is ever requested.

---

## Timezones, Retention & Rollups

- **Storage**: All timestamps use PostgreSQL `timestamptz` in UTC.
- **Civil-day reporting**: Date filters (`today`, `yesterday`, `7`, `30`, `90`, `custom` inclusive `from`/`to` up to 366 days) and daily series align cleanly to `Asia/Ho_Chi_Minh` (`UTC+07:00`).
- **Retention & rollups**: Retention is configurable in `/admin/settings` (`7`–`365` days, default `90`). `softlab.maintain()` aggregates finished Ho Chi Minh civil days into `softlab.analytics_daily_rollups` (retained for `730` days / 2 years) before purging expired raw `analytics_sessions`, `analytics_events`, `application_errors`, and `request_limits`. Distinct visitors across arbitrary multi-day ranges beyond raw retention cannot be reconstructed by summing daily unique counts, so prior-period comparisons beyond raw retention are shown as unavailable rather than fabricated zeros.

---

## Admin Reports Reference (13 Views)

1. **Overview (`/admin/overview`)**: Unique consenting visitors, session starts, `page_view`s by occurrence date, average duration (`started_at` through last observed activity, capped at period end), new vs returning visitors (from earliest retained session), workspace entry and error rates (percentage-point deltas), live visitor count, SVG daily chart, and summary tables.
2. **Live activity (`/admin/live`)**: Sessions active within the last 120 seconds (`ended = false`) plus newest 50 non-heartbeat events from the last 10 minutes, auto-polled every 30 seconds while visible.
3. **Visitors (`/admin/visitors`)**: Latest 200 active consenting visitors in the period with shortened anonymous IDs, session counts, room entries, source, device, country, and first/last seen.
4. **Traffic sources (`/admin/sources`)**: Platform sources, referring domains, landing paths (`/` or `other`), and approved UTM groupings.
5. **Geography (`/admin/geography`)**: Coarse country breakdown (`Unknown` locally).
6. **Devices (`/admin/devices`)**: Device tier (`Desktop`, `Mobile`, `Tablet`, `Unknown`), OS, browser, in-app webview, viewport tier (`small`, `medium`, `large`), and browser language.
7. **Room analytics (`/admin/rooms`)**: Per-room requested entries, successes, failures, skip/failure rates, average transition load time (`transition_completed`), and average room duration (`room_exited`). Personal Room (`node_02`) reflects offline status.
8. **Tool analytics (`/admin/tools`)**: All 12 registered tools (`TOOL_REGISTRY`), CV Library chapters, camera permission conversion, camera lifecycle counts, and mobile dock usage. Elapsed tool duration relies on observed `tool_closed` events (abrupt tab crashes may omit final durations).
9. **Terminal analytics (`/admin/terminal`)**: Terminal ready count, recognized public command counts, unknown commands, and room selector opens.
10. **User journey (`/admin/journey`)**: Sequential session funnel (`page_view` → `terminal_ready` → `room_enter_requested` → `room_entered` → `tool_opened` → `tool_used`) across All / Desktop / Mobile cohorts (Tablet included in All), plus transition outcomes.
11. **Error logs (`/admin/errors`)**: Sanitized error categories (`application_error`, `asset_load_failed`, `webgl_error`, `room_load_failed`, `camera_error`).
12. **Settings (`/admin/settings`)**: Raw retention editor (`7`–`365` days), maintenance toggle, bilingual terminal notice, and collection posture.
13. **Security (`/admin/security`)**: Active admin session expiry, multi-session revocation (**Revoke other sessions**), and security audit log.

Aggregate report CSV exports (`overview`, `devices`, `sources`, `rooms`, `tools`, `errors`) preserve the selected date range, escape CSV quotes, and neutralize spreadsheet formulas with a leading `'`.

Related documents: [Admin Architecture & Setup](README.md) · [Verification Report](verification.md) · [Production Deployment Guide](../../devops/DEPLOYMENT.md)
