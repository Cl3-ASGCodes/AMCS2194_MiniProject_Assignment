# Progress Export — ACG Platform

> **Archived / superseded:** historical snapshot only. Do not use as current branch, status, or implementation guidance.

Generated: 2026-11-22
Purpose: frontend/backend progress handoff for another agent to cross-check the committed M4/M5/M6 social-layer and moderation-enforcement work and the uncommitted SQL wipe/reseed update.

## 1. Context and constraints

- Repo: `/home/c3/Documents/GitHub/AMCS2194_MiniProject_Assignment`
- Branch/HEAD: `Cl3-branch` / `7b11047` (social-layer and moderation-enforcement work is committed).
- Worktree is dirty with the uncommitted SQL wipe/reseed update (`backend/src/db/reset.js`, `ALLOW_DB_WIPE`, dev API route, tester card, tests, and docs).
- Do not stash, reset, switch branches, or commit without explicit instruction. The SQL wipe/reseed pass updated source and documentation.
- API contract: `/api/v1`, `{ data, meta? }`, `{ error: { code, message, requestId, details? } }`, bearer JWT, camelCase fields.
- `unwrap()` returns `response.data`, so detail/edit callers must use `result?.data || result`.
- JWT role remains `user`/`admin`; `user_roles` grants are authoritative for effective roles.
- Effective roles: `user`, `creator`, `moderator`, `admin`, `post_moderator`, `forum_moderator`, `forum_owner`.
- `MODERATION_ROLES = ['admin', 'moderator', 'post_moderator', 'forum_moderator', 'forum_owner']`.
- Dev role switcher gate: `NODE_ENV !== 'production' && REACT_APP_ENABLE_DEV_ROLE_SWITCHER === '1'`; `.env:42` sets it to `1` while `.env.example:42` sets it to `0`.
- Webhook source of truth: `POST /api/v1/payments/webhook` from `backend/src/app.js:25-26`.
- Backend integration passes with `ACG_TEST_DB=dev` and host mappings from the root `.env`; plain `npm run test:integration` fails env validation from the host and must not be used as the rerun command. Redis needs an inline password in `REDIS_URL` (`redis://:<REDIS_PASSWORD>@localhost:<REDIS_HOST_PORT>`); omitting it produced `NOAUTH`.
- No final reseed was performed after the 2026-11-22 run; integration tests clean up their generated users.
- `PageState` hides children visually but JSX children are evaluated eagerly; null-safe optional chaining is required inside its children.

## 2. Backend progress

Current uncommitted social-layer work:

- Author identity serialization: `backend/src/modules/users/users.serializer.js` now emits `{ id, username, displayName, avatarUrl }` for posts/feed, forum, and creator responses.
- Additive migration `backend/src/db/migrations/20261122000000-engagement-access.js`; `required_tier_id` added to `feed_posts` in `backend/src/schema.sql` and `FeedPost.requiredTierId` in the model. Write validation requires the tier to belong to the post author.
- Central entitlements in `backend/src/modules/access/`: admin/creator bypass, active or cancelled-but-unexpired subscription access, and a same-creator tier-price unlock rule. `GET /creators/:creatorId/access` returns `hasAccess`, `activeTierIds`, `maxTierPrice`, `following`, `followerCount`, and `tiers[]`; `GET /creators/:creatorId/posts` returns `{ data, meta }` with serialized unlocked/locked posts.
- `backend/src/modules/posts/post.serializer.js` is shared by `/posts`, `/feed`, and creator posts. Locked list posts serialize to `{ locked: true, teaser, access: { requiredTierId, requiredTierName, requiredTierPrice, reason: 'SUBSCRIPTION_REQUIRED' } }` with no `postContent`/`mediaUrl`/`contentId`/`artworkId`; locked `GET /posts/:id` returns 403 `CONTENT_LOCKED` with `error.details`.
- Engagement models and modules: comments, likes, follows, shares, and forum replies. Mounted APIs: `GET /comments?targetType=&targetId=`, `POST /comments`, `DELETE /comments/:id`, `PUT`/`DELETE /likes` with `{ targetType, targetId }` body, `PUT`/`DELETE /follows/:id`, `POST /posts/:id/share`, `GET`/`POST /forum/threads/:id/replies`, and `DELETE /forum/threads/:id/replies/:replyId`.
- Creator dashboard endpoints `GET /creator/dashboard/overview`, `/supporters`, `/income`, `/activity` are reporting only: read-only supporter list, no payouts/withdrawals/provider actions or complimentary grants.
- Cache middleware now sets `Vary: Authorization` and `Cache-Control: private, no-store` for authenticated or locked responses; `backend/src/services/cache.js` gained content-cache invalidation used by post writes.
- New tests: `backend/tests/modules/access-gating.test.js`, `engagement.test.js`, `creator-dashboard.test.js`; integration cleanup covers generated engagement rows.
- Moderation enforcement: migrations `20261122120000-moderation-enforcement.js` and `20261122130000-add-legal-case-items-updated-at.js` add `scam`, `moderation_violations`, `moderation_evidence`, `moderation_legal_cases`, `moderation_legal_case_items`, and `updated_at` parity. Models are auto-loaded from `backend/src/db/models/moderation*.model.js` and mirrored in `backend/src/schema.sql`.
- `backend/src/modules/moderation/moderation.service.js` records confirmed violations, counts three in any rolling 90-day window to auto-ban, sends transactional reporter/target notifications, preserves hashed evidence, and freezes immutable SHA-256 legal snapshots. Admin-only routes cover evidence/legal actions and manual report-action `suspend`/`ban`; duplicate confirmations return 409.
- `backend/src/services/userStatus.js` centralizes account-status side effects for admin and moderation flows; `notifyActor()` passes the transaction into `notify()` so notices commit atomically with enforcement writes.
- New test: `backend/tests/modules/moderation-enforcement.test.js` (4 integration cases); test cleanup deletes generated legal cases by creator.
- SQL wipe/reseed: `backend/src/db/reset.js` drops/recreates `DB_NAME` with a maintenance MySQL connection, reopens Sequelize, runs all Umzug migrations, applies `backend/src/seed.sql` statement-by-statement, invalidates cache keys, and reports core row counts. Exposed as `npm run db:reset -- --confirm=<DB_NAME>` and `POST /api/v1/dev/db/reset` (admin-only). Guards require non-production `NODE_ENV`, `ALLOW_DB_WIPE=true`, a safe schema name, exact typed confirmation, and a Redis lock.
- New tests: `backend/tests/modules/db-reset-guards.test.js` and `backend/tests/modules/db-reset-route.test.js`; full destructive reseed smoke stays manual.

Earlier baseline work retained:

- Purchase quote preview: `GET /purchases/quote`, validated query, strict rate limit, delegated to `payments.quote()`.
- `/users/me` returns `grants` for frontend scoped-role checks.
- Admin dashboard metrics: migration `20261121123000-dashboard-metrics.js`, request/ad-event capture, admin reporting APIs, and `backend/tests/modules/dashboard.test.js`.

## 3. Frontend progress

Current uncommitted social-layer work:

- Shared UI in `frontend/src/components/ui.js`: `AuthorLink` (to `/u/:username` when a handle exists, otherwise `/posts?authorId=<id>`), `EngagementBar`, and `LockedPostCard`; `PostCard`/`ItemCard` use `AuthorLink`, and `TierCard` supports `onTip(tier)`.
- API wrappers added in `frontend/src/api/modules.js` for `creators`, `engagement`, `creatorDashboard`, and forum replies.
- New `social.*` i18n namespace in `frontend/src/i18n/modules.js` for all four locales (`en`, `ms`, `zh`, `ja`): follow/following, tip actions, engagement actions, comments/replies, locked post/paywall, creator stats, and notices.
- Reusable `TipForm.js`/`TipModal.js`; `/tips` reuses `TipForm`, and `TierBrowsePage` opens `TipModal` from tier cards.
- Feed UI: `FeedPage` has a Following tab and engagement controls; `PostListPage` has a `requiredTierId` composer field and engagement controls; `PostDetailPage` handles 403 `CONTENT_LOCKED` paywalls and uses `AuthorLink`; `CommentModal.js` supports comment/reply listing, create and delete.
- `PublicProfilePage` uses real creator access/posts APIs with hero/follow/tip actions, locked teasers, and a view-creator-feed link.
- `ForumThreadsPage`/`ForumThreadPage` use `AuthorLink`; `ForumThreadPage` has reply list/composer/delete dialogs.
- New route `/creator/dashboard` with `RoleRoute roles={['creator', 'admin']} requireVerified`, nav link in `config/navigation.js`, and `CreatorDashboardPage.js` with reporting-only sections.
- New tests: `CommentModal.test.js`, `ForumAuthorReplies.test.js`, `CreatorDashboardPage.test.js`; updated feed, profile, tier, PublicProfile, and `ui` tests.
- Moderation UI: `ModerationPage.js` adds report action/severity controls, confirm/dismiss, violation counts, evidence preservation, and legal packet selection with JSON/CSV downloads; `ReportForm.js` supports `scam` and `reportedUserId`.
- `ProfilePage.js` shows the own-profile violation banner from `moderation.myViolations()`; `NotificationBell.js` renders localized violation notice payloads/fallbacks. i18n and `app.css` add action/severity/legal/banner styles and strings in all four locales.
- New/updated tests: `ModerationPage.test.js`, `ReportForm.test.js`, `ProfilePage.test.js`, and `NotificationBell.test.js`.

Earlier baseline work retained: scoped moderation/grants, busy states, first/last pagination, checkout quote preview, admin dashboard UI with loader hook, and public ad impression/click capture.

## 4. Verification evidence

| Check | Result |
| --- | --- |
| Backend lint | PASS — 0 errors, 1 pre-existing warning at `backend/src/services/notify.js:6` |
| Backend unit | PASS — 5 suites, 30 tests; 15 suites/56 DB tests skipped by design; 20 suites/86 tests total |
| Backend integration | PASS — 20 suites, 86 tests with host-side `.env` mappings |
| Frontend tests | PASS — 44 suites, 181 tests (`CI=true npm test -- --watchAll=false --runInBand`) |
| Production build | PASS — `CI=true npm run build` |
| `git diff --check` | PASS — no output |
| Latest report timestamp | `POST_TEST_REPORT.md` §0 = 2026-11-22 |

Integration passed via host mapping with the root `.env` loaded through dotenv: `MYSQL_DATABASE`/`MYSQL_USER`/`MYSQL_PASSWORD` → `DB_NAME`/`DB_USER`/`DB_PASSWORD`, `DB_HOST=localhost`, `DB_PORT=$MYSQL_HOST_PORT`, `REDIS_URL="redis://:${REDIS_PASSWORD}@localhost:${REDIS_HOST_PORT}"`, `JWT_ACCESS_SECRET=$JWT_SECRET`, S3 endpoint/key fallbacks, and `ACG_TEST_DB=dev`, then `./node_modules/jest/bin/jest.js --runInBand` from `backend/`. Plain `npm run test:integration` fails env validation from the host; omitting the inline Redis password produced `NOAUTH`. No final reseed was performed after this run; integration tests clean up their generated users.

Re-run commands:

```bash
cd backend && npm run lint
cd backend && npm test -- --runInBand
# backend integration: load ../.env via dotenv, then export the mappings below
export DB_HOST=localhost DB_PORT="$MYSQL_HOST_PORT" ACG_TEST_DB=dev
export DB_NAME="$MYSQL_DATABASE" DB_USER="$MYSQL_USER" DB_PASSWORD="$MYSQL_PASSWORD"
export REDIS_URL="redis://:${REDIS_PASSWORD}@localhost:${REDIS_HOST_PORT}"
export JWT_ACCESS_SECRET="$JWT_SECRET"
export S3_ENDPOINT="${S3_ENDPOINT:-$S3_PUBLIC_ENDPOINT}"
export S3_ACCESS_KEY="${S3_ACCESS_KEY_ID:-$S3_ACCESS_KEY}"
export S3_SECRET_KEY="${S3_SECRET_ACCESS_KEY:-$S3_SECRET_KEY}"
./node_modules/jest/bin/jest.js --runInBand
cd ../frontend && CI=true npm test -- --watchAll=false --runInBand
cd ../frontend && CI=true npm run build
git diff --check
```

## 5. Docs synced

- `Documentation/PRODUCT_AGENT_HANDOFF.md`: version 1.4, social-layer and moderation-enforcement module/endpoint/data-model/cache notes, SQL wipe/reseed CLI/dev endpoint, host Redis password mapping, §8.3 current results, and stale gaps corrected.
- `Documentation/UX_REGENERATION_GUIDE.md`: version 1.2, shared social UI kit, moderation action/legal UX, page map, `social.*`/moderation i18n contract, interaction gates, backlog status, and current verification results.
- `Documentation/TEST_CASES.md`: added `GATE-01..08`, `ENG-01..10`, `CRE-01..06`, `MOD-11..17`, `NOT-06`, `UI-27..36`, and `DB-08..10`; matrix recomputed to `379 / 164 pass / 0 fail / 215 not run`.
- `Documentation/POST_TEST_REPORT.md`: current 2026-11-22 update at top, matrix aligned to `TEST_CASES.md`, evidence counts refreshed, older figures labeled historical.
- `Documentation/PROGRESS_HANDOFF.md`: this file — date/HEAD, constraints, backend/frontend progress, evidence, rerun commands, and cross-checks.
- `backend/docs/ERD_changes.md`: moderation tables, relationships, `scam` category, and follow-up `updated_at` migration.

## 6. Please cross-check

- HTTP-level gating and engagement behavior with a real dev token: locked list teaser shape, locked detail 403 `CONTENT_LOCKED`, like/comment/follow/share round trips, and `/creators/:creatorId/access` snapshots.
- `GET /creator/dashboard/*` role/verified guards and that no payout/withdrawal/provider affordance appears in the UI.
- Browser flows for the Following tab, `CommentModal`, `CONTENT_LOCKED` paywall, `TipModal`, `AuthorLink` destinations, forum replies, and `/creator/dashboard` states; no browser/manual UAT evidence was produced in this run.
- `Vary`/`no-store` headers and content-cache invalidation after post writes; GATE-08 (post-`endDate` expiry) has no committed automated assertion.
- `NotificationBell` still uses raw API calls and has no toggle/read error handling; only UI behavior was previously tested.
- Moderation flow: confirm three reports for one user, verify 90-day auto-ban and target/reporter notifications, then verify admin-only evidence preservation, legal case creation, and JSON/CSV export in the dev UI.
- Verify non-admin evidence/legal/manual status actions return 403, duplicate confirmations return 409, and exports reject non-JSON/CSV formats.
- Browser-check moderation action controls, legal packet download, profile violation banner, and `violation.confirmed` bell rendering; no manual UAT evidence was produced in this run.
- Deliverables smoke tester and responsive/keyboard checks were not re-driven headlessly.
- Do not run plain host-mode integration; use the host mapping in §4 (with the inline Redis password) or a container run with `ACG_TEST_DB=dev`.
