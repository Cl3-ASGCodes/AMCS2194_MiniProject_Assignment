# Post Test Report — ACG Content Platform

> **Archived / superseded:** historical test snapshot only. Current automated counts are in [PRODUCT_AGENT_HANDOFF.md](../PRODUCT_AGENT_HANDOFF.md) §8.3.

- **Executed at:** 2026-11-22 (latest verification at the time)
- **Branch:** `Cl3-branch` (`e67ee08` last commit; worktree dirty with the uncommitted M4/M5/M6 social-layer and moderation-enforcement updates)
- **Main reference:** `main` / `origin/main` (`76aa401`)
- **Plan:** `TEST_CASES.md`
- **Canonical contract:** `Documentation/PRODUCT_AGENT_HANDOFF.md` sections 3 and 9
- **Mode:** automated regression including social gating, engagement, creator dashboard, moderation enforcement/legal packets, and UI social/moderation flows; no commits made

## 0. Current verification update (2026-11-22)

| Check | Result |
|---|---|
| Backend lint | **PASS** — 0 errors, 1 pre-existing warning in `backend/src/services/notify.js:6` |
| Backend unit (`npm test -- --runInBand`) | **PASS** — 5 suites, 30 tests; 15 suites/56 DB tests skipped by design; 20 suites/86 tests total |
| Backend integration | **PASS** — 20 suites, 86 tests, run from `backend/` with the root `.env` loaded via dotenv and host mappings (`ACG_TEST_DB=dev`); plain `npm run test:integration` fails env validation from the host |
| Frontend tests (`CI=true npm test -- --watchAll=false --runInBand`) | **PASS** — 44 suites, 181 tests |
| Frontend production build (`CI=true npm run build`) | **PASS** — compiled successfully |
| `git diff --check` | **PASS** — no output |

Host mapping for integration: `MYSQL_DATABASE`/`MYSQL_USER`/`MYSQL_PASSWORD` → `DB_NAME`/`DB_USER`/`DB_PASSWORD`, `DB_HOST=localhost`, `DB_PORT=$MYSQL_HOST_PORT`, `REDIS_URL="redis://:${REDIS_PASSWORD}@localhost:${REDIS_HOST_PORT}"`, `JWT_ACCESS_SECRET=$JWT_SECRET`, S3 endpoint/key fallbacks, then `./node_modules/jest/bin/jest.js --runInBand`. The inline Redis password is required; the older host-side snippet without it produced `NOAUTH`.

Moderation migrations `20261122120000-moderation-enforcement.js` and `20261122130000-add-legal-case-items-updated-at.js` were applied successfully before integration verification; the latter fixes the `updated_at` column required by Sequelize timestamps on `moderation_legal_case_items`.

No final reseed was performed after this run; integration tests clean up their generated users. The tables/evidence in the original sections below record earlier regression runs; §1 figures are labeled historical.

## 1. Executive summary — earlier baseline (superseded by §0)

These figures record the initial pass and are retained for history; use §0 for current verification.

| Check | Result |
|---|---|
| Backend lint (`npm run lint`) | **PASS with warnings** — 0 errors, 2 pre-existing unused-variable warnings |
| Backend unit tests (`npm test -- --runInBand`) | **PASS** — 3 suites passed, 24 tests passed, 5 suites/21 DB tests skipped by design |
| Backend integration run 1 (`npm run test:integration`) | **PASS** — 8 suites, 45 tests |
| Backend integration run 2 after clean reseed | **PASS** — 8 suites, 45 tests |
| Frontend tests (`CI=true npm test -- --watchAll=false`) | **PASS** — 3 suites, 14 tests |
| Production build (`npm run build`) | **PASS** — compiled successfully |
| `git diff --check` | **PASS** — no output |
| `/health` | **PASS** — `{"ok":true,...}` |
| `/dev/deliverables.html` | **PASS** — HTTP 200 |
| Final DB state | Restored from `backend/src/seed.sql`; `users=2000`, `items=3020`, `tiers=1022`, `purchases=12010`, `posts=15000` |

**Exit status at that historical baseline:** **No known defects in the executed automated set.** Full `TEST_CASES.md` exit was still not met because 213 listed cases had no committed automated assertion or required browser, load, scanner, or configuration-driven tooling; the current count is 214 (§5).

## 2. Test setup and method

Before each integration run the dev database was dropped, recreated with `utf8mb4`, migrated, and loaded from `backend/src/seed.sql`. Backend and worker were stopped for the reset and restarted afterward. Plain `npm test` skips DB suites; `ACG_TEST_DB=dev` runs them against the dev DB, so clean reseeds were used to mitigate the lack of a separate test database.

For the earlier baseline runs, the final reseed was performed after the second integration run, followed by health, deliverables-page, and row-count checks. No final reseed was performed after the 2026-11-22 social-layer run.

## 3. Defect status

### DEF-001 — Feed response length exceeded `limit` when ads were interleaved — **RESOLVED**

- **Root cause:** `backend/src/modules/feed/feed.service.js` previously limited posts first, then inserted up to three active ads without reapplying `page.limit`; `meta.total` also counted posts only.
- **Fix:** active ads are resolved first; `adSlots = min(activeAds, max(0, limit - 1))`, `postLimit = limit - adSlots`, and post offsets advance by `postLimit`. Interleaved ads are capped by `adSlots`, `data.length <= limit`, and `meta.total` counts posts plus ad slots across pages.
- **Test coverage:** `backend/tests/modules/m5.test.js:75` now asserts the length bound, ad-slot count, total consistency, relevance length bound, and no duplicate posts across pages.
- **Verification:** passed in both clean-seed full integration runs.

### DEF-002 — Dashboard aggregates returned zeroes and ad performance count failed — **RESOLVED**

- **Root cause:** `dashboard.service.js` treated Sequelize `QueryTypes.SELECT` results as `[results, metadata]`, but Sequelize returns only the rows array for `SELECT`; the count subquery also omitted `FROM ad_event_daily e`.
- **Fix:** use the returned row array directly and include the missing `FROM` clause.
- **Test coverage:** `backend/tests/modules/dashboard.test.js` asserts admin-only access, ad event dedupe/rollup, overview aggregates, grouped details, error logs, and path normalization.
- **Verification:** passed in the full 16-suite integration run.

No other defect was found in executed tests.

## 4. API contract cross-check with `main`

- `Cl3-branch` matches `main` at the contract/core level: `/api/v1` prefix, `{ data, meta? }` success envelope, `{ error: { code, message, requestId, details? } }` error envelope, JWT bearer auth, camelCase API fields, and `page`/`limit` pagination.
- `Cl3-branch` is additive: it registers skins, tiers, subscriptions, items, purchases, tips, posts, feed, forum, admin/role-grant, moderation (including enforcement/legal packets), notification, and ads modules on the same contract.
- `Cl3-branch` also corrects `main`'s production base-URL drift (`/api` → `/api/v1` in `frontend/Dockerfile` and `docker-compose.prod.yml`).
- `TEST_CASES.md` and `AGENT_GUIDELINE.md` have now been aligned to the canonical JWT `/api/v1` contract; stale mock-auth and `success`-envelope statements were removed or marked legacy.
- Webhook documentation drift was cleaned in this pass: `README.md`, `Documentation/STACK.md`, and `docker-compose.dev.yml` now use the mounted path `/api/v1/payments/webhook`.

## 5. Results matrix — TEST_CASES.md section 18

“Pass” means an automated assertion with matching scenario intent passed against the canonical contract. “Not run” means no committed automated assertion exists or the case needs tooling/configuration not present in the repo. Updated 2026-11-22 for the social gating, engagement, creator dashboard, moderation enforcement/legal packet, UI social/moderation, and DB reset guard/API cases; counts match `TEST_CASES.md` §18.

| Area | Total | Pass | Fail | Blocked / Not run | Notes |
|---|---:|---:|---:|---:|---|
| AUTH | 15 | 6 | 0 | 9 | Bearer-token intent covered for unauthenticated, role, status, owner, and public-read cases. |
| VAL | 20 | 6 | 0 | 14 | Includes feed `limit=1000` clamp and `meta.limit` normalization. |
| TIER + ACC | 35 | 12 | 0 | 23 | Tier CRUD, ownership, access, cancellation, and delete-with-subscribers covered. |
| SUB | 20 | 5 | 0 | 15 | Subscribe, duplicate, failed payment, cancel, and cross-user cancel covered. |
| ITEM | 16 | 6 | 0 | 10 | Create, validation, ownership update/delete, and public list covered. |
| PUR + TIP | 22 | 8 | 0 | 14 | Purchase/currency/failure/list/fee, quote preview, and dedicated Tip model covered. |
| PAY | 13 | 4 | 0 | 9 | Currency charge, ref format, routing, and failure trigger covered at unit level. |
| POST + FEED | 36 | 12 | 0 | 24 | Post CRUD/FK/ownership and feed pagination/ad-slot/relevance intent covered. DEF-001 fixed. |
| GATE | 8 | 7 | 0 | 1 | Locked shapes, `CONTENT_LOCKED`, bypass/subscription rules, and creator snapshots; post-`endDate` expiry not automated. |
| FOR | 22 | 11 | 0 | 11 | Categories, thread CRUD, ownership, duplicate, search, sanitization, dialog confirmations, and status feedback intent covered. |
| ENG | 10 | 10 | 0 | 0 | Comments/replies, likes, follows, shares, forum replies, UI gates, and invalid targets. |
| ADM + SKIN | 37 | 15 | 0 | 22 | Ads CRUD, active-window, user-status, and skin list/buy/apply/reset covered. |
| DASH | 6 | 6 | 0 | 0 | Admin-only dashboard access, ad event dedupe/rollup, overview aggregates, grouped details, error log filtering, path normalization, and dashboard UI loading/refresh covered. |
| CRE | 6 | 6 | 0 | 0 | Creator role gate, overview, read-only supporters, income, activity, and UI states. |
| ROL | 10 | 5 | 0 | 5 | Active grant list, scoped grant, `/users/me` grants, frontend scoped-role guards, eligibility floors, token cache, and JWT elevation guard covered; owner-exit and last-admin cases not automated. |
| MOD | 17 | 12 | 0 | 5 | Adds repeated-violation auto-ban, duplicate confirmation, admin-only evidence/legal/status actions, legal JSON/CSV export, and own violation summary; API reason-limit, self-report, and notification sync not fully asserted. |
| NOT | 6 | 4 | 0 | 2 | Adds violation notice payload/rendering intent; mark-all and full lifecycle notification types not asserted. |
| MOCK + INT + DB | 24 | 4 | 0 | 20 | Adds DB reset guard and dev API coverage; full destructive reseed smoke remains manual. No committed DB constraint/index tests. |
| SEC | 14 | 4 | 0 | 10 | Utility-level injection/XSS/IDOR intent only; no ZAP or full IDOR sweep. |
| UI | 36 | 21 | 0 | 15 | Adds moderation action/legal controls, scam attribution, profile banner, and violation notification rendering; no Playwright/Cypress UAT. |
| NFR | 6 | 0 | 0 | 6 | No load, soak, 100-concurrency, DB restart, or logger request-id verification. |
| **Total** | **379** | **164** | **0** | **215** | 43.3% of listed cases had passing automated intent coverage. |

## 6. Evidence by command

Current (2026-11-22, HEAD `e67ee08`):

```text
Backend lint (npm run lint):
  0 errors, 1 pre-existing warning
  backend/src/services/notify.js:6

Backend unit (npm test -- --runInBand):
  5 suites, 30 tests passed
  15 suites/56 DB tests skipped by design
  20 suites/86 tests total

Backend integration (host-side .env + mappings, ACG_TEST_DB=dev):
  20 suites, 86 tests passed

Frontend (CI=true npm test -- --watchAll=false --runInBand):
  44 suites, 181 tests passed

Frontend production build (CI=true npm run build):
  Compiled successfully.

git diff --check:
  no output
```

Historical baseline (earlier runs; superseded by the block above):

```text
Backend unit:    10 skipped/5 passed suites, 30 skipped/30 passed tests
Backend integration (container): 16 suites, 65 tests
Frontend:        40 suites, 147 tests
Fresh schema + seed row counts:
  users=2000 roles=7 user_roles=2536 post_moderators=4 forum_moderators=8 forum_owners=8 forum_posts=25
```

Warnings observed but not attributed to failures: AWS SDK `NodeVersionSupportWarning` on node `v20.20.2`, frontend `punycode` deprecation, and Jest forced exit from open Redis/Socket handles.

## 7. Limitations

1. The deliverables smoke suite was expanded with role/report/notification checks but was not driven headlessly in this pass; earlier HTTP 200 availability was rechecked.
2. DB-01..07, SEC-05..12, UI-12/19, remaining ROL/MOD/NOT cases, and all NFR cases need schema introspection, scanners, browser automation, or load tooling not present in the repo.
3. `MOCK_AUTH=false`, `PAYMENT_PROVIDER=bogus`, and other configuration-switch cases remain untested because those switches are not implemented.
4. The one pre-existing lint warning is unrelated to the feed change and is not a blocker.
5. “Document the decision” items were resolved in the canonical handoff and the remaining README/STACK webhook drift was cleaned in this pass.
6. The 2026-11-22 social-layer/moderation run has no final reseed and no browser/manual UAT evidence; GATE-08 (expiry after `endDate`) has no committed automated assertion.
7. Moderation admin action/legal controls, JSON/CSV downloads, profile violation banner, and notification rendering have component/integration coverage but no browser click-through evidence.
8. The SQL wipe/reseed CLI and dev endpoint have guard/route unit coverage; full destructive drop/migrate/seed smoke (DB-10) was not run in this pass.

## 8. Recommendations

1. Keep the new feed rule: `limit` and `meta.total` count all entries, including ads, with at least one post slot when posts exist.
2. Add automated coverage for the 214 unrun IDs, prioritising GATE-08, the remaining P1 moderation validation/self-report cases, security, pagination boundary, subscription edge, ad-window, and IDOR cases.
3. Add Playwright or Cypress for UI-02..UI-26 and a k6/Artillery job for NFR-01..NFR-04.
4. Keep the webhook path aligned to `backend/src/app.js` when editing setup docs or compose files.
5. Address the one lint warning opportunistically; it does not affect the current exit result.
