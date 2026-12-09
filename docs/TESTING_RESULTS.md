# ACG Platform — Testing Results

Results for the current build, measured **2026-12-09** in this workspace.
Earlier reports are archived under `Documentation/archive/` (see
`POST_TEST_REPORT.md` / `TEST_SUMMARY_REPORT.md` there) and are superseded by
this document.

## Environment

| Item | Value |
|---|---|
| OS / runtime (host) | Linux (project in `~/Documents/GitHub/…`), Node from the dev containers |
| Frontend | react-scripts 5 (Jest + Testing Library), `CI=true … --watchAll=false` |
| Backend | Jest 29; unit mode on host, DB-backed mode in Docker with `ACG_TEST_DB=dev` |
| Database for integration | Dev-stack MySQL 8 (`docker-compose.dev.yml`), seed data already applied |

## Commands and results

| Gate | Command | Result |
|---|---|---|
| Frontend unit/component | `CI=true npm test --prefix frontend -- --watchAll=false` | ✅ **64 suites passed (64 total); 345 tests passed, 1 skipped, 346 total** |
| Frontend production build | `npm run build --prefix frontend` | ✅ Compiled successfully (output removed after verification; `build/` is gitignored) |
| Backend lint | `npm run lint --prefix backend` | ✅ ESLint clean (exit 0) |
| Backend unit (host) | `npm test --prefix backend` | ✅ **11 suites passed, 19 skipped; 67 tests passed, 80 skipped, 147 total** (DB-integration suites auto-skip without `ACG_TEST_DB`) |
| Backend DB subset (Docker) | `… -e ACG_TEST_DB=dev -e NODE_ENV=test backend npx jest tests/modules/content-library.test.js tests/modules/messages-persistence.test.js --runInBand` | ✅ **2 suites passed; 9 tests passed** (library tags/detail + messaging persistence: blocks/requests/inbox) |
| Repo hygiene | `git diff --check` | ✅ Clean (LF endings, no trailing whitespace) after the repo-wide cleanup |

Notes:

- The single skipped frontend test is pre-existing.
- Backend DB suites are **skipped, not failed**, when `ACG_TEST_DB` is unset —
  always run them in Docker for a full gate:
  `npm run test:integration --prefix backend` (inside the dev backend
  container, `ACG_TEST_DB=dev jest --runInBand`).
- Build/coverage artefacts (`frontend/build`, `frontend/coverage`) are
  gitignored and were removed after verification.

## Coverage by area

### Frontend (64 test files under `frontend/src/`)

Component/integration tests with mocked APIs cover: layout & navigation
(incl. phone Menu sheet parity and portrait search-in-menu), home page &
discovery shelves, library cards + content detail + reader overlay, gallery,
marketplace tiers/items pagination hooks, auth pages (incl. “no dev tools on
login”), messages page, admin/creator pages, forum/feed, pagination, toasts,
ui primitives, and utility hooks (`useResponsivePageSize`,
`useDebouncedValue`, …). Responsive CSS itself has no automated viewport
tests — behaviour is asserted at the component/hook level and verified
manually per breakpoint (see manual checks below).

### Backend (30 test files under `backend/tests/`)

- **Unit (host, no DB)**: utils, app wiring, services that do not need MySQL.
- **DB-backed (`ACG_TEST_DB=dev`)**: `content-library`, `messages-persistence`,
  `access-gating`, `roles`/`admin-roles`, `m4` (tiers/subscriptions/items/
  purchases/tips), `m5` (posts/feed), `m6` (forum), `m8` (admin/reports),
  `moderation` + `moderation-enforcement`, `artworks`, `feed-following-db`,
  `notifications`, `payments`/`webhook` (mock provider), `skins`,
  `creator-dashboard`/`dashboard`, `devtools` (incl. production block),
  `db-reset-*` guards.
- Earlier detailed case catalogue: `Documentation/archive/` →
  `TEST_CASES.md` was archived with the legacy docs; scenario IDs (AUTH, VAL,
  TIER, SUB, ITEM, PUR, TIP, PAY, POST, FEED, …) still map to the suites above.

## Manual verification performed for this build

- Demo seeder ran **twice** against the dev database (idempotent); demo login
  for `aria_creator` succeeded and `GET /api/v1/contents` returned the seeded
  tags for *Skyline Harbor* / *The Lighthouse Ledger*.
- Phone/tablet layouts checked by breakpoint CSS review: PC rail, tablet icon
  rail (≤1099px), phone bottom bar + Menu sheet (≤767px), short-height
  landscape compaction, full-screen phone dialogs/reader, portrait
  search-in-menu.
- Production-build behaviour: devtools route/module blocked under
  `NODE_ENV=production` (covered by `devtools.test.js` + route mounting), no
  dev role switcher in the login UI (covered by `LoginPage` tests).

## Historical defects (from the archived test summary)

Fixed in earlier iterations and covered by regression tests: forum `hot/top`
sorting 500s, feed pagination repeats, gallery link to a non-existent route,
stale moderation API paths in tests, a post-search assertion that contradicted
global search, environment-fragile assertions, and the gallery image-fallback
loading failure. See `Documentation/archive/TEST_SUMMARY_REPORT.md` (FIX-01…07)
for details.

## Remaining gaps & recommended acceptance gate

Known gaps (not failures):

1. No browser/E2E suite (e.g. Playwright) — cross-browser and real-device
   viewport/orientation checks are manual.
2. No automated visual-regression tests for the responsive breakpoints.
3. Live Stripe (real keys, Connect payouts, disputes/refunds) is untested;
   the mock provider + webhook handlers are unit/DB tested only.
4. Optional integrations (DeepL, FCM, image moderation, FX provider) are
   config-gated and untested without keys.

Suggested gate before merging/deploying a change:

```bash
CI=true npm test --prefix frontend -- --watchAll=false   # expect all pass
npm run lint --prefix backend                            # expect clean
docker compose -f docker-compose.dev.yml run --rm --no-deps \
  -e ACG_TEST_DB=dev -e NODE_ENV=test backend npx jest --runInBand
npm run build --prefix frontend                          # expect "Compiled successfully"
git diff --check                                         # expect clean
```

Plus a manual smoke pass with the demo accounts (creator publish → reader
reads with tags → subscribe/checkout in test mode → message/block → report →
moderate) on desktop and one phone viewport.
