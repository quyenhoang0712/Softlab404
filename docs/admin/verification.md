# Admin Terminal verification

Verified on 3 December 2026 with isolated PostgreSQL and GoTrue containers. Browser checks exercised a production Vite build through its real local HTTP API. Traffic came from consenting test browsers.

| Check | Result |
| --- | --- |
| PostgreSQL, GoTrue, schema and API suite | 7 passed before UI integration and 7 after. The lifecycle test exercised all reports, exports, duplicate-event handling, active expiry, RLS permissions, session replay, other-session revocation and authentication throttling. |
| Frontend unit tests | 20 passed, including private guest routing and the root command allowlist. |
| Python regression suite | 41 passed. (Desktop Python suite, since removed; preserved at git tag `desktop-final`.) |
| Production build | TypeScript and Vite passed. |
| Desktop and mobile | Chromium desktop in English and an emulated iPhone in Vietnamese visited all 13 views. The original Terminal window and header remained mounted across sign-in and sign-out. A shortened mobile viewport kept the focused prompt visible. |
| Commands | Tested navigation, help, invalid input, refresh, clear, logout and exit. Commands and sidebar selected the same routes. The workspace and prompt survived clearing console output. |
| Authentication | Tested direct protected route, password masking, credential exclusion from guest history, verified identity state and root identity. The old cookie returned HTTP 401 after sign-out. No 3D scene or camera assets were requested on the admin path. |
| Live activity | A second consenting browser generated real events observed in the event table. The visible feed polls every 30 seconds. |
| Bundle secrets | No configured local database URLs, rate-limit secrets, owner or app database passwords, local signing secrets or QA administrator password matched the production JS/CSS output. |

## Bundle size

Gzip level 6, bytes per resource summed across each entry's static-import graph, with shared files counted once. Measurements exclude fonts, browser overhead, streamed data and deferred room assets. Baseline is public commit `cae9fb1`, before Admin V1.

| Entry | JavaScript | CSS |
| --- | ---: | ---: |
| Original public Terminal | 85,834 | 14,399 |
| Current guest Terminal, tracking off | 87,529 | 14,449 |
| Current guest Terminal with tracker loaded | 89,554 | 14,449 |
| Current Terminal with Admin module loaded | 100,757 | 18,391 |

## Files for this refinement

- The shared window and route transitions are in `frontend/src/web/terminal/TerminalWindow.tsx`, `frontend/src/web/terminal/adminMode.ts`, `frontend/src/web/main.tsx` and `frontend/src/web/public.tsx`. The tracker ends the public session when entering the restricted area in `frontend/src/web/analytics/client.ts`.
- Authentication and report views live in `frontend/src/web/admin/Admin.tsx`. The command prompt and whitelist live in `CommandLine.tsx` and `commands.ts`. The presentation uses `admin.css`, `terminal.css` and `i18n.ts` in the same directory.
- `backend/reports.mjs` extends the existing protected live report with its 50 newest non-heartbeat events from the last ten minutes. It displays sanitized names, categories, shortened session IDs and timestamps.
- `frontend/tests/admin-commands.test.mjs` covers the command whitelist. [Admin setup, Terminal mode and endpoints](README.md) alongside [event definitions](analytics.md) document the underlying architecture and analytics contract.
- Screenshots from the isolated build show [authentication](../../docs/screenshots/admin-v1/login.webp), [overview](../../docs/screenshots/admin-v1/overview.webp), [live events](../../docs/screenshots/admin-v1/live.webp), [tools](../../docs/screenshots/admin-v1/tools.webp) and [mobile](../../docs/screenshots/admin-v1/mobile.webp).

The browser checks used device emulation. Physical iOS keyboard behavior, hosted Vercel routing, production credentials and the hosted retention schedule require verification in their respective environments.
