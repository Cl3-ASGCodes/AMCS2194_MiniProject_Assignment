# Progress Export — ACG Platform

Generated: 2026-11-21
Purpose: frontend/backend progress handoff for another agent to cross-check.

## 1. Context and constraints

- Repo: `/home/c3/Documents/GitHub/AMCS2194_MiniProject_Assignment`
- Branch/HEAD: `Cl3-branch` / `062964d`
- Worktree was already dirty with 102 modified/untracked paths before this export file.
- No commits were made. Do not stash, reset, switch branches, or commit without explicit instruction.
- API contract: `/api/v1`, `{ data, meta? }`, `{ error: { code, message, requestId, details? } }`, bearer JWT, camelCase fields.
- `unwrap()` returns `response.data`, so detail/edit callers must use `result?.data || result`.
- JWT role remains `user`/`admin`; `user_roles` grants are authoritative for effective roles.
- Effective roles: `user`, `creator`, `moderator`, `admin`, `post_moderator`, `forum_moderator`, `forum_owner`.
- `MODERATION_ROLES = ['admin', 'moderator', 'post_moderator', 'forum_moderator', 'forum_owner']`.
- Dev role switcher gate: `NODE_ENV !== 'production' && REACT_APP_ENABLE_DEV_ROLE_SWITCHER === '1'`; `.env:42` sets it to `1` while `.env.example:42` sets it to `0`.
- Webhook source of truth: `POST /api/v1/payments/webhook` from `backend/src/app.js:25-26`.
- Integration tests must run with `ACG_TEST_DB=dev` inside the backend container; the host `npm run test:integration` fails env validation.
- `PageState` hides children visually but JSX children are evaluated eagerly; null-safe optional chaining is required inside its children.

## 2. Backend progress

- Added purchase quote preview:
  - Schema: `backend/src/modules/purchases/purchases.schema.js:21`
  - Service wrapper: `backend/src/modules/purchases/purchases.service.js:34`
  - Route/OpenAPI registration: `backend/src/modules/purchases/purchases.routes.js:21`, `:33`
  - Delegates to `payments.quote()` at `backend/src/services/payments.js:28`
  - Route shape: `GET /purchases/quote`, `Auth`, strict rate limit, validated query.
- `/users/me` now returns `grants` for frontend scoped-role checks:
  - `backend/src/modules/users/users.serializer.js:10`
- Admin dashboard metrics:
  - Migration: `backend/src/db/migrations/20261121123000-dashboard-metrics.js`
  - Models: `adEvent.model.js`, `adEventDaily.model.js`, `requestMetricMinute.model.js`, `requestErrorLog.model.js`
  - Request observation and path normalization: `backend/src/services/requestMetrics.js`, `backend/src/middleware/requestLogger.js`, `backend/src/middleware/errorHandler.js`
  - Ad event capture: `backend/src/modules/ads/ads.service.js`, `ads.schema.js`, `ads.routes.js`
  - Admin APIs: `backend/src/modules/admin/dashboard.schema.js`, `dashboard.service.js`, `admin.routes.js`
  - Tests: `backend/tests/modules/dashboard.test.js`
- Tests added:
  - Quote service helper: `backend/tests/modules/payments.test.js:42`
  - Grants in `/users/me`: `backend/tests/modules/devtools.test.js:36`

## 3. Frontend progress

- Envelope/null handling fixed:
  - `frontend/src/features/feed/PostDetailPage.js:43`, `:69`, `:144`
  - `frontend/src/features/forum/ForumThreadPage.js:44`, `:78`, `:108`
  - `frontend/src/features/feed/PostListPage.js:110`
  - `frontend/src/features/forum/ForumThreadsPage.js:135`, `:168`
- Scoped moderation/grants:
  - `MODERATION_ROLES` / `GLOBAL_ROLES`: `frontend/src/auth/AuthContext.js:8`, `:10`
  - `hasRole` denies scoped roles when grants are absent: `AuthContext.js:40-53`
  - Route/nav/home gating: `frontend/src/App.js:73`, `frontend/src/components/Layout.js:21`, `frontend/src/features/home/HomePage.js:19`, `:29`
- Busy states:
  - `frontend/src/components/VerifyBanner.js:14`, `:25`
  - Forgot/reset buttons use `common.sending`.
- Pagination first/last/out-of-range:
  - `frontend/src/components/Pagination.js:11`, `:19`, `:29`
- Checkout preview:
  - API method: `frontend/src/api/modules.js:44`
  - Debounced quote effect: `frontend/src/features/marketplace/CheckoutPage.js:64-80`
  - Preview UI: `CheckoutPage.js:153-157`
  - i18n keys in en/ms/zh/ja: `frontend/src/i18n/modules.js:79`, `:247`, `:415`, `:583`
- Admin dashboard:
  - API wrappers: `frontend/src/api/modules.js`
  - Loader hook with cache/abort/refresh: `frontend/src/features/admin/useAdminDashboardData.js`
  - UI and route: `frontend/src/features/admin/AdminDashboardPage.js`, `frontend/src/App.js`, `frontend/src/components/Layout.js`
  - i18n/styles: `frontend/src/i18n/modules.js`, `frontend/src/styles/app.css`
  - Public ad impression/click capture: `frontend/src/features/ads/ActiveAdsPage.js`
- Added/updated tests:
  - `frontend/src/features/admin/AdminDashboardPage.test.js`
  - `frontend/src/features/feed/PostDetailPage.test.js`
  - `frontend/src/features/forum/ForumThreadPage.test.js`
  - `frontend/src/features/feed/PostListPage.test.js`
  - `frontend/src/features/forum/ForumThreadsPage.test.js`
  - `frontend/src/features/marketplace/CheckoutPage.test.js`
  - `frontend/src/components/FormBusyStates.test.js`
  - `frontend/src/components/NotificationBell.test.js`
  - `frontend/src/auth/authRoles.test.js`
  - `frontend/src/components/RoleRoute.test.js`
  - `frontend/src/features/home/HomePage.test.js`
  - `frontend/src/components/PageState.test.js`

## 4. Verification evidence

| Check | Result |
| --- | --- |
| Backend lint | 0 errors, 1 pre-existing warning at `backend/src/services/notify.js:6` |
| Backend unit | 5 suites, 30 passed; 10 suites/30 skipped by design; 60 total |
| Backend integration | 16 suites, 65 passed |
| Frontend tests | 21 suites, 61 passed |
| Production build | Compiled successfully |
| `git diff --check` | Clean |
| Latest report timestamp | `POST_TEST_REPORT.md:3` = `2026-11-21T13:05Z` |

Final dev DB reseed after integration verification: stopped `backend`/`worker`, dropped and recreated `acg_platform` as `utf8mb4`, ran migrations, loaded `backend/src/seed.sql`, then restarted services. Verified `users=2000`, `user_roles=2536`, `items=3020`, `tiers=1022`, `purchases=12010`, `tips=20`, `subscriptions=15000`, `forum_categories=8`, `test_residue=0`, and empty `ad_events`/`ad_event_daily`/`request_metrics_minute`/`request_error_logs`; `GET /health` returned `{"ok":true,...}`.

Re-run commands:

```bash
cd backend && npm run lint
cd backend && npm test -- --runInBand
docker compose -f docker-compose.dev.yml exec -T -e ACG_TEST_DB=dev backend npm test -- --runInBand
cd frontend && CI=true npm test -- --watchAll=false
cd frontend && npm run build
git diff --check
```

## 5. Docs synced

- `POST_TEST_REPORT.md`: §0/§5/§6 counts and evidence updated; dashboard defects recorded; earlier figures labeled historical.
- `TEST_CASES.md`: added `DASH` cases and updated matrix to `329 / 116 pass / 0 fail / 213 not run`; deep link fixed to `/forum/threads/5`.
- `Documentation/PRODUCT_AGENT_HANDOFF.md`: added `/purchases/quote` and dashboard routes/UI; §8.3 counts updated.
- `Documentation/UX_REGENERATION_GUIDE.md`: HEAD/date/baseline/line refs and `/admin/dashboard` page map updated.
- `Documentation/SEED_DATA_COMPATIBILITY_SPEC.md`: stale expected baselines updated.
- `README.md`, `AGENT_GUIDELINE.md`: stale statuses corrected.

## 6. Please cross-check

- HTTP-level `/purchases/quote` auth/validation; current test is service-level:

```bash
curl -H "Authorization: Bearer <token>" 'http://localhost:5000/api/v1/purchases/quote?amount=10&currency=USD&country=MY'
```

- Real dev-token/grant behavior for scoped forum roles and `/moderation`.
- Browser checkout preview, first/last pagination, forgot/reset/resend disabled states.
- `NotificationBell` still uses raw API calls and has no toggle/read error handling; only UI behavior is newly tested.
- Deliverables smoke tester and browser/manual responsive/keyboard checks were not re-driven headlessly.
- Do not run host-mode integration; use the container command in §4.
