# Test Summary Report

**Project:** ACG Content Platform (AMCS2194 Mini Project)
**Date:** 2026-12-08
**Scope:** Frontend unit/component tests, frontend production build, frontend coverage, backend lint, backend unit tests, and backend integration tests against the Docker dev stack.
**Status:** All test suites green after the defect fixes plus the library/gallery redesign.

---

## 1. Executive summary

| Area | Result | Detail |
|---|---|---|
| Frontend tests | **PASS** | 62/62 suites, 336 passed, 1 skipped, 337 total |
| Frontend production build | **PASS** | Compiled successfully; no build-blocking warnings |
| Frontend coverage | **PARTIAL** | Statements 74.23%, branches 70.29%, functions 68.43%, lines 75.59% |
| Backend lint | **PASS** | 0 errors, 0 warnings |
| Backend unit tests (host) | **PASS** | 11 passed, 18 skipped suites; 67 passed, 76 skipped tests |
| Backend integration tests (Docker) | **PASS** | 29/29 suites; 143/143 tests |

Six defects and test-drift issues found during the initial run were fixed and verified:

1. Forum `hot`/`top` sorting returned HTTP 500 (SQL alias bug).
2. Feed pagination could repeat a post across pages (no unique tiebreaker).
3. Artwork gallery linked to a route that did not exist.
4. Moderation tests called the old report API path.
5. Post-search test contradicted intended global search behaviour.
6. Webhook test depended on Stripe environment variables; creator-dashboard test used a fragile `"99"` substring assertion.

The only remaining skipped test is a deliberate `it.skip` in the frontend moderation suite. This iteration also added the two-tab Library page, the `/api/v1/contents/library` endpoint, and a full Art Gallery refactor (URL state, sorting, tag chips, skeleton/error states, shared pagination, and a lightbox).

---

## 2. Environment

| Item | Value |
|---|---|
| OS | Linux |
| Node | v22.23.1 (host), v20.20.2 (backend container) |
| npm | 10.9.8 |
| Frontend | React 18, react-scripts 5.0.1, Jest via CRA, Testing Library |
| Backend | Express, Sequelize 6, Jest 29.7.0, Supertest 7.3.2 |
| Integration stack | `docker-compose.dev.yml`: MySQL 8.0, Redis 7, RustFS, Mailpit, backend/worker containers |
| Integration mode | `ACG_TEST_DB=dev` executed inside the `backend` container |
| Secrets | Root `.env` present; container had `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` set |

---

## 3. Commands executed

### Frontend

```bash
cd frontend
CI=true npx react-scripts test --watchAll=false --ci
CI=true npx react-scripts test --watchAll=false --ci --coverage
CI=false npx react-scripts build
```

### Backend

```bash
cd backend
npm install                 # host node_modules was missing declared deps
npx eslint src
CI=true npx jest --runInBand # unit mode, integration suites skip unless ACG_TEST_DB=dev
```

### Backend integration (Docker)

```bash
docker compose -f docker-compose.dev.yml exec -T -e ACG_TEST_DB=dev backend npx jest --runInBand
docker compose -f docker-compose.dev.yml exec -T -e ACG_TEST_DB=dev backend npx jest --runInBand tests/modules/content-library.test.js
```

---

## 4. Frontend results

### 4.1 Test run

```
Test Suites: 62 passed, 62 total
Tests:       1 skipped, 336 passed, 337 total
```

The only skipped test is:

- `src/features/moderation/ModerationPage.test.js:101` — `prepares and downloads a legal packet from selected reports`

### 4.2 Coverage

```
Line coverage:       75.59%
Statement coverage:  74.23%
Branch coverage:     70.29%
Function coverage:   68.43%
Files instrumented:  119
```

| Area | Statements | Branches | Functions |
|---|---:|---:|---:|
| All files | 74.23% | 70.29% | 68.43% |
| components | 92.76% | 79.71% | 90.68% |
| config | 100.0% | 98.83% | 100.0% |
| hooks | 93.54% | 74.19% | 92.59% |
| context | 88.0% | 75.0% | 100.0% |
| features (artworks) | 63.59% | 59.13% | 58.66% |
| features (content) | 29.75% | 34.46% | 30.55% |
| auth | 58.03% | 75.86% | 37.03% |
| api | 37.18% | 14.75% | 20.74% |
| i18n | 0.0% | 0.0% | 0.0% |

**Files still at 0% coverage:**

- `src/App.js`
- `src/index.js`
- `src/i18n/index.js`
- `src/i18n/modules.js`
- `src/components/ui.js`
- `src/features/artworks/ArtworkModal.js`
- `src/features/content/ChapterModal.js`
- `src/features/content/ContentDashboard.js`
- `src/features/content/ContentModal.js`
- `src/features/content/ReaderPage.js`
- `src/features/marketplace/TipModal.js`
- `src/features/messages/MessagesPage.js`
- `src/features/misc/NotFoundPage.js`
- `src/features/reports/ReportsPage.js`

`LibraryPage.js` (86.4% statements), `ContentCard.js` (100%), `ArtGalleryPage.js` (79.2%), `ArtworkDetailPage.js` (72.3%), and the placeholder helpers are now covered by dedicated suites.

**Weakest tested feature areas (statement coverage):**

- `CreatorItemManagePage.js` — 64.9%
- `ModerationPage.js` — 67.7%
- `ForumThreadsPage.js` — 71.1%
- `ForumCategoriesPage.js` — 72.0%
- `FeedPage.js` — 63.1%
- `MessagesPage.js` — 0%
- `ReportsPage.js` — 0%

### 4.3 Production build

```
Compiled successfully.

222 kB     build/static/js/main.2d2506df.js
17.04 kB   build/static/css/main.dda6c857.css
```

The CRA production build completed without compile errors. A standalone `npx eslint src` cannot run because the frontend has no ESLint config file; linting is performed through `react-scripts build`.

---

## 5. Backend results

### 5.1 Lint

```
0 errors, 0 warnings
```

### 5.2 Unit test mode (host, integration suites skipped)

```
Test Suites: 18 skipped, 11 passed, 11 of 29 total
Tests:       76 skipped, 67 passed, 143 total
```

### 5.3 Integration mode (Docker, `ACG_TEST_DB=dev`)

```
Test Suites: 29 passed, 29 total
Tests:       143 passed, 143 total
```

All feature suites pass: auth/app, roles, admin-roles, access-gating, payments, webhook, notifications, skins, reports, devtools, dashboard, creator-dashboard, posts/feed UX, engagement, forum visibility, M4, M5, M6, M8, artworks, content library, moderation and moderation enforcement, db-reset, and image moderation.

---

## 6. Defects fixed

### FIX-01 — Forum thread sorting `hot` / `top` returned HTTP 500

**Root cause:** Sequelize aliases the table as `ForumThread`, but raw order literals referenced the physical table name `forum_threads`, producing:

```
Unknown column 'forum_threads.is_pinned' in 'order clause'
```

**Fix:** Updated `backend/src/modules/forum/forum.service.js` to use the `ForumThread` alias in the engagement subquery and order clauses, and added `['id', 'DESC']` as a deterministic tiebreaker for default, `top`, and `hot` sorting.

**Verification:** `tests/modules/m6.test.js` now passes (4/4 tests).

### FIX-02 — Feed pagination could repeat posts

**Root cause:** Posts were ordered by `isPinned` then `createdAt` only. When timestamps tied, `LIMIT/OFFSET` was non-deterministic and a post could appear on two pages.

**Fix:** Added `['id', 'DESC']` as the final sort key in `backend/src/modules/feed/feed.service.js` for both the paged path and the relevance candidate path; the in-memory relevance sort also breaks ties on id.

**Verification:** `tests/modules/m5.test.js` now passes.

### FIX-03 — Artwork gallery linked to a non-existent route

**Root cause:** `ArtGalleryPage.js` linked to `/artworks/:id`, but no such route existed in `App.js`, so clicks landed on the not-found page.

**Fix:** Added `frontend/src/features/artworks/ArtworkDetailPage.js` (load, not-found state, owner edit via existing `ArtworkModal`, delete with confirmation) and registered `/artworks/:id` in `App.js`. Added `ArtworkDetailPage.test.js`.

**Verification:** New suite passes (2 tests); full frontend suite green.

### FIX-04 — Moderation tests used stale report API paths

**Root cause:** Report CRUD moved to `/api/v1/reports`, but two test helpers still posted to `/api/v1/moderation/reports`, causing 404s.

**Fix:** Updated `tests/modules/moderation-enforcement.test.js` and `tests/modules/moderation.test.js` to use `/api/v1/reports`.

**Verification:** Both suites now pass.

### FIX-05 — Post-search test contradicted global search behaviour

**Root cause:** `/api/v1/posts?q=` is a public global list, but the test expected a stranger's matching post to be excluded. That expectation was wrong for the endpoint under test.

**Fix:** Updated `tests/modules/feed-following-db.test.js` to expect both matching posts, and added an assertion that a `hidden` post is excluded from search results.

**Verification:** Suite now passes.

### FIX-06 — Environment-dependent and fragile assertions

- **Webhook tests:** `tests/modules/webhook.test.js` now mocks `src/services/stripeEnabled` so the test does not depend on Stripe env vars. Passes on host and in Docker.
- **Creator dashboard tests:** `tests/modules/creator-dashboard.test.js` no longer asserts `JSON.stringify(body)` does not contain `"99"` (tier names include timestamps that may legitimately contain `99`). It now asserts the specific leaked amount is absent from the structured data.

### FIX-07 — Artwork gallery could not load and had no image fallback

**Root cause:** Two separate issues kept artwork images from appearing:

- `GET /api/v1/artworks` hung because `pagination` was passed as a function factory instead of being invoked (`pagination` vs `pagination()`).
- The artwork service included `User` as `creator`, but `Artwork` had no Sequelize association, so list/detail reads threw `User is not associated to Artwork!`.
- Media values are stored as storage keys, but the artworks API returned them raw, so uploaded artwork images could not load.

**Fix:**

- Invoked the pagination middleware in `artworks.routes.js`.
- Added `Artwork.belongsTo(User, { as: 'creator' })` in `artwork.model.js`.
- Added artwork serialization that resolves `mediaUrl` and creator `avatarUrl` through `storage.urlFor`.
- Added six local SVG artwork placeholders under `frontend/public/artwork-placeholders/` and a deterministic helper (`artworkPlaceholder.js`).
- The gallery, detail page, and upload preview now use a local placeholder when an artwork has no media or its image fails to load. The upload preview also shows the selected local file immediately instead of an unresolved storage key.

**Verification:** New backend suite `tests/modules/artworks.test.js` (3 tests) and frontend suites `ArtGalleryPage.test.js` / `ArtworkDetailPage.test.js` (5 tests) pass. Live `GET /api/v1/artworks?limit=2` returns `200` with resolved image URLs.

### FIX-08 — Library and Art Gallery redesign

This iteration replaced the minimal library stub and the gallery's single-page fetch loop with URL-driven, accessible pages.

**Backend**

- Added authenticated `GET /api/v1/contents/library`, paginated with `q`, `type`, `page`, and `limit`.
- The endpoint unions two creator sources: active/cancelled-but-unexpired `UserSubscription` tiers and `Follow` rows where `followerId = user.id`.
- Library results are always `status = 'published'`; an empty creator set returns an empty page without querying content.
- Content list rows now include `chapterCount` from one grouped `Chapter.count` query per page instead of one query per row, and summaries expose the `creator` identity with a resolved avatar URL.
- The `/library` route is registered before `/:contentId` so "library" is not parsed as an id.

**Frontend**

- `LibraryPage.js` is now a two-tab page: public **Browse** and **My library**. Tab, search, type and page state live in the URL; requests run through `useAsyncSections` with abort support.
- Added shared `ContentCard`, deterministic local cover placeholders (`frontend/public/cover-placeholders/`), skeletons, retry/error, empty states, result counts, and shared pagination. Signed-out readers see a sign-in call to action on the My library tab.
- `ArtGalleryPage.js` now keeps `q`, `tag`, `sort` and `page` in the URL, debounces typing, aborts stale requests, supports newest/oldest sorting via `dir`, and renders skeleton, refresh and retry states.
- Gallery tag chips, a reset action, result counts, shared `Pagination`, a quick-view lightbox, `ConfirmDialog` deletion, and `StatusDialog` success/error feedback replace the previous `window.confirm`/`alert` flow.
- The masonry `column-count` layout was replaced with a responsive CSS grid so DOM, tab and visual order match. Creator rendering is null-safe.

**Verification:** New backend suite `tests/modules/content-library.test.js` (5 tests) covers followed/subscribed results, empty libraries, `q`/`type` filters, auth, and list metadata. New frontend suites cover `LibraryPage` (8 tests) and the expanded `ArtGalleryPage` (9 tests, including URL filters, lightbox, delete confirmation and owner controls).

### ENV-01 — Host backend `node_modules` out of sync

21 backend suites initially failed to load because `cookie-parser` was declared but missing from host `node_modules`. `npm install` resolved it. Keep host dependencies in sync or run backend tests inside the Docker container.

### LINT-01 — Unused variable in notification service

Removed the unused `push` destructured parameter in `backend/src/services/notify.js`. Lint is now clean.

---

## 7. Remaining coverage gaps and recommendations

### Frontend — add tests for

1. `ReaderPage` — TOC load, chapter navigation, novel vs comic rendering, error states.
2. `ContentDashboard`, `ContentModal` and `ChapterModal` — content CRUD and chapter/page upload (the library browse/my-library flows are now covered).
3. `MessagesPage` — conversation load, send, empty/error states.
4. `ReportsPage` — report submission, staff queue, legal case export.
5. `ArtworkModal` — upload validation and error states (gallery loading, placeholders, lightbox and delete flow are already covered).
6. `App.js` routing — guard redirects, unknown route, artwork detail route.
7. `i18n/index.js` — language detection and fallback behaviour.
8. Un-skip the moderation legal packet test.

### Suggested acceptance gate before merge

- [x] Frontend: all tests pass and build succeeds.
- [x] Backend: `npx eslint src` clean.
- [x] Backend unit tests pass on a clean host install.
- [x] Backend integration tests pass in Docker with `ACG_TEST_DB=dev`.
- [x] Forum sorting and feed pagination regressions covered by existing failing tests.
- [x] Stale test paths/expectations corrected.
- [x] Artwork detail route implemented and tested.
- [x] Content library endpoint covered for subscribed/followed creators, filters and auth.
- [x] Library and gallery URL state, lightbox and delete flows covered.

---

## 8. Raw result appendix

### Frontend

```
Test Suites: 62 passed, 62 total
Tests:       1 skipped, 336 passed, 337 total

Coverage:
Statements : 74.23%
Branches   : 70.29%
Functions  : 68.43%
Lines      : 75.59%

Build:
Compiled successfully.
222 kB     build/static/js/main.2d2506df.js
17.04 kB   build/static/css/main.dda6c857.css
```

### Backend unit (host)

```
Test Suites: 18 skipped, 11 passed, 11 of 29 total
Tests:       76 skipped, 67 passed, 143 total
```

### Backend integration (Docker, `ACG_TEST_DB=dev`)

```
Test Suites: 29 passed, 29 total
Tests:       143 passed, 143 total
```

### Backend lint

```
0 errors, 0 warnings
```

---

## 9. Conclusion

The frontend is green across 62 suites with a successful production build. Coverage is healthy on shared components and hooks; the main remaining frontend risk is untested reader/content-authoring/messages/reports/artwork-upload flows. The Library and Art Gallery pages now share the same URL-state, pagination, skeleton/error and dialog patterns as the rest of the app.

The backend is fully green: lint clean, host unit tests passing, and all 29 integration suites passing in the Docker dev stack. The earlier user-facing defects (forum sorting 500 and non-deterministic feed pagination) remain fixed, and the new content-library endpoint is covered by its own integration suite.
