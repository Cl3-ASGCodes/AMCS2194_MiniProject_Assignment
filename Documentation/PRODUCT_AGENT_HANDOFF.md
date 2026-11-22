# ACG Platform — Agent Handoff

As-built product context for the next LLM/agent, human maintainer, or reviewer. This is a working document, not a marketing summary: it records what exists, where it lives, what is verified, and where source/docs disagree.

## Document control

| Field | Value |
|---|---|
| Version | 1.1 |
| Last verified | 2026-11-21 |
| Branch in workspace | `Cl3-branch` |
| HEAD at verification | `062964d` |
| Worktree at verification | Dirty: modified tracked files plus untracked module/page/test/doc files |
| Tracking status | This file and `AGENT_GUIDELINE.md` are tracked and dirty; `Documentation/TEST_CASES.md`, `Documentation/POST_TEST_REPORT.md`, and the handoff snapshots are untracked |
| Owner | Project maintainer / assigned agent |
| Committed verification artifacts | None; results below are command summaries, not stored logs |

## 0. Read this first

Use this file as the **as-built briefing** for continuing work. It describes what the repository actually does today, not what was originally planned.

When older documents disagree, use this precedence:

1. Source code in `backend/src/**`, `frontend/src/**`, migrations, and package scripts.
2. Runtime evidence: `GET /health`, `GET /api/v1/docs.json`, `/dev`, and `/dev/deliverables.html`.
3. This handoff document.
4. `AGENT_GUIDELINE.md` and [validation spec](./ACG%20Platform%20Module%20Validation%20Specification.md) as **scope/intent** only.
5. `README.md`, `Documentation/STACK.md`, and platform-specific guides as onboarding/setup guidance only.

Do not copy values from the root `.env` into docs or code. Document variable names only. Never add a production auth bypass or expose dev tooling in production.

## 1. Product snapshot

ACG is an Anime / Comic / Games community platform. The delivered build is full-stack for the assignment modules but backend-heavy for the broader platform spec: auth/profile/upload/notification primitives plus M4/M5/M6/M8, skins, and mock-first payments.

| Area | Current state |
|---|---|
| API | Express REST API under `/api/v1`; generated OpenAPI at `GET /api/v1/docs.json` |
| Auth | Real JWT access token + rotating opaque refresh cookie; dev-only token mint at `POST /api/v1/dev/token` |
| Database | MySQL 8 via Sequelize; additive migrations via Umzug |
| Cache / queues / realtime | Redis for response/account cache and BullMQ; Socket.io with Redis adapter but no module handlers |
| Storage | S3-compatible storage; RustFS in dev, external S3/R2 in prod |
| Delivered modules | M4 tiers/subscriptions/marketplace/purchases/tips, M5 posts/feed, M6 forum with scoped roles, M8 admin ads/user status/role grants, moderation/reports, notifications, profile skins, mock-first payments |
| Frontend | React SPA with auth/profile primitives plus role-aware pages for M4/M5/M6/M8, moderation, skins, checkout, tips, public ads, and a dev-only role switcher |
| Platform primitives | auth, users, uploads, notifications, mail, audit, tags, i18n, FX, moderation, translate, Stripe webhook verification |

Module status summary:

| Module area | Status | Notes |
|---|---|---|
| Auth/profile/users/uploads | Delivered primitives | Real JWT sessions, profile/settings, presigned uploads |
| M4 marketplace | Delivered | Tiers, subscriptions, items, purchases, tips; no admin user-list route |
| M5 posts/feed | Delivered | CRUD posts + paginated feed with relevance sort and actor-aware hidden-post filtering |
| M6 forum | Delivered | Category create/update/leave, scoped owner/moderators, hidden-thread visibility, full thread CRUD |
| M8 admin/ads | Delivered | Admin ad CRUD, user status, user role grants, dashboard metrics, and public active-ads listing |
| Roles/moderation/notifications | Delivered | Global/scoped roles, report queue, post/thread moderation, reporter/author notifications |
| Skins | Delivered | Skin item browse/apply/reset; ownership enforced via paid purchases |
| Payments | Delivered mock-first; Stripe partial | Mock charge helpers and webhook verification exist; no mounted checkout/connect API routes |
| Reader/content/artwork/chat | Planned or schema-only | Tables may exist; no mounted API module |
| Socket events | Partial | Server and user rooms exist; no module event handlers registered |

Repository entrypoints:

- `backend/src/index.js` — API server.
- `backend/src/worker.js` — BullMQ worker.
- `backend/src/db/migrate.js` — migration runner.
- `frontend/src/index.js` — React SPA.
- `scripts/dev.sh` — supported dev-stack lifecycle commands.
- `docker-compose.dev.yml` — local stack.
- `docker-compose.prod.yml` — Caddy + frontend nginx + backend + worker.

## 2. Runtime topology

### 2.1 API process

`backend/src/app.js` builds the Express app in this order:

1. `serverTiming`, `requestId`, `requestLogger`, `helmet`, CORS with credentials.
2. Non-production static dev tools at `/dev` (`backend/src/app.js:23`).
3. Raw-body Stripe webhook at `POST /api/v1/payments/webhook` before JSON parsing (`backend/src/app.js:26`).
4. `express.json`, `cookieParser`, locale detection, `optionalAuth`.
5. `GET /health`.
6. `app.use('/api/v1', rate.general, routes)`.
7. Centralized 404 and error handlers.

`backend/src/routes.js` mounts all module routers and registers `GET /api/v1/docs.json`.

### 2.2 Worker and background jobs

`backend/src/worker.js` runs BullMQ workers:

| Queue | Purpose | Concurrency / schedule |
|---|---|---|
| `mail` | Send queued template email | concurrency 5 |
| `retention` | Token/notification/audit retention and async user purge | concurrency 1, daily `0 3 * * *` |
| `fx` | Refresh FX rates | concurrency 1, every 12 hours |

Queue defaults are centralized in `backend/src/queues/index.js`: 3 attempts, exponential backoff, bounded completed/failed retention.

### 2.3 Events, sockets, and cache

- `backend/src/services/events.js` is an in-process event bus.
- `backend/src/listeners.js` handles `USER_DELETED` and `USER_PURGE`.
- `backend/src/sockets/index.js` initializes Socket.io with Redis pub/sub, JWT handshake auth, and a per-user room `user:{id}`. No module-specific socket handlers are registered yet.
- Redis keys in use include `acct:{userId}`, `http:{locale}:{url}`, `stripe:evt:{id}`, and BullMQ/Socket.io internal keys.

### 2.4 Dev vs prod

| Concern | Dev | Prod |
|---|---|---|
| Dev tools | `/dev` UI and `/api/v1/dev/*` API mounted only when `NODE_ENV !== 'production'` | Not mounted; `devtools.routes.js` throws in production |
| Hosts | frontend `:3000`, API `:5000`, Mailpit `:8025`, S3 console via configured host port | Caddy `:80/:443` → frontend nginx → backend `:5000`; MySQL/Redis internal |
| Storage | RustFS + bucket init | External S3/R2 |
| TLS | none / self-signed via Caddy if tested locally | Caddy automatic HTTPS |
| Dependencies | Source is bind-mounted; anonymous `/usr/src/app/node_modules` volume is reused | Dependencies are baked into the image at build time |
| Dependency changes | After changing `package.json`, run `bash scripts/dev.sh rebuild` (`up --build -V`) or stale volumes can crash startup with `MODULE_NOT_FOUND` | Rebuild/redeploy the image; no anonymous dev volume involved |

## 3. Request lifecycle and conventions

### 3.1 Envelopes

Success responses are normally:

```json
{ "data": {}, "meta": { "page": 1, "limit": 20, "total": 0, "hasMore": false } }
```

Error responses are normally:

```json
{ "error": { "code": "VALIDATION", "message": "...", "requestId": "...", "details": [] } }
```

Exceptions: `GET /health`, `GET /api/v1/docs.json`, and the Stripe webhook return raw payloads.

### 3.2 Validation and pagination

- Input validation is Zod-based through `backend/src/middleware/validate.js`; parsed values are attached to `req.validated`.
- Validation failures use code `VALIDATION` with HTTP 400.
- Pagination is applied via `backend/src/middleware/pagination.js`: `?page=1&limit=20`, default 20, max 100, sortable allow-list per route, optional `dir=asc|desc`.
- Feed pagination is consistent with other lists: `limit` and `meta.total` count every entry, including interleaved ads. Ad slots are `min(active ads, max(0, limit - 1))`, so at least one post is possible; post pages advance by `limit - ad slots`.

### 3.3 Auth and account state

- Access token: JWT bearer in `Authorization: Bearer <token>`; default TTL `15m` (`JWT_ACCESS_TTL`).
- Refresh token: opaque, hashed in DB, rotated, delivered as httpOnly cookie `acg_rt` under `/api/v1/auth`; default lifetime `30` days; reuse triggers family revocation. Cookie is `SameSite=lax` and `Secure` in production.
- JWT role claim is restricted to `user` or `admin`. All effective roles (`user`, `creator`, `moderator`, `admin`, `post_moderator`, `forum_moderator`, `forum_owner`) are loaded from `user_roles` by `backend/src/modules/roles/roles.service.js`; `users.role` is legacy display only.
- Route guards: `requireAuth`, `requireRole(...)`, `optionalAuth`; `optionalAuth` attaches a user when possible but never rejects the request. `requireRole` checks `req.actor.roles`, not the JWT claim.
- Account guards: `requireVerifiedEmail`, `requireNotBanned`; `accountStatus='pending'` means email not verified, and `suspended|banned|deleted` are blocked.
- Account and role snapshot is cached for 60s at `actor:{userId}` (legacy `acct:{userId}` is also invalidated); call `invalidateActor(userId)` after role, verification, ban/unban, deletion, or birth-date changes.
- Frontend access token is memory-only in `frontend/src/api/client.js`; page reloads restore sessions through `POST /auth/refresh` using the cookie. Refresh is single-flight, and auth endpoints are excluded from automatic retry to avoid token-reuse detection.
- Frontend `setDevBypass(true)` adds `X-Dev-Bypass: 1` only when `NODE_ENV !== 'production'`; `AuthContext` resets it on apply/clear.

### 3.4 Caching and rate limits

- Anonymous GET responses may be cached by `cacheResponse(ttl)`; logged-in requests are never response-cached. Cache hits add `X-Cache: HIT`, misses add `X-Cache: MISS`.
- Rate limits from `backend/src/middleware/rateLimit.js`:

| Limiter | Window / limit |
|---|---|
| `general` | 60s / 300 |
| `auth` | 15m / 20 |
| `strict` | 60s / 10 |

- All limiters are skipped in `NODE_ENV=test`.
- `rate-limit-redis` is installed but no shared store is configured in `backend/src/middleware/rateLimit.js`; current limits are process-local.
- In non-production only, header `X-Dev-Bypass: 1` skips limiting for the tester pages. This header is ignored in production.

### 3.5 Ownership, sanitization, i18n

- Ownership/role checks live in services via `backend/src/utils/ownership.js` and `backend/src/modules/roles/roles.service.js`; update/delete is owner, scoped forum moderator/owner, global moderator, post moderator where applicable, or admin.
- Text is sanitized server-side with `backend/src/utils/sanitize.js`.
- Locale/country resolution is in `backend/src/middleware/locale.js`; supported backend locales are `en`, `ms`, `zh`, `ja`.
- Frontend translations are merged from `frontend/src/i18n/index.js` and `frontend/src/i18n/modules.js`; module strings exist in all four locales but need native review.

### 3.6 Frontend route map

- Public: `/`, `/login`, `/register`, `/verify-email`, `/forgot-password`, `/reset-password`, `/u/:username`, `/unauthorized`, `/tiers`, `/items`, `/posts`, `/posts/:id`, `/feed`, `/forum`, `/forum/threads`, `/forum/threads/:id`, `/ads/active`.
- Auth: `/profile`, `/settings`, `/subscriptions/me`, `/purchases/me`.
- Verified: `/checkout/:id`, `/tips`, `/skins`.
- Creator/admin: `/creator/tiers` (creator only), `/creator/items` (creator/admin).
- Admin: `/admin/ads`, `/admin/users`, `/admin/dashboard`; Moderation: `/moderation`.
- `RoleRoute` (`frontend/src/components/RoleRoute.js`) checks `user.roles[]` (with legacy `user.role` fallback) and `user.accountStatus === 'active'` when `requireVerified` is set; backend guards remain authoritative.
- `DevRoleSwitcher` (`frontend/src/components/DevRoleSwitcher.js`) is a one-click role-login panel hidden unless `REACT_APP_ENABLE_DEV_ROLE_SWITCHER=1` and `NODE_ENV !== 'production'`. It offers User, Creator, Moderator and Admin buttons; `useDevRoleLogin` calls `POST /api/v1/dev/token`, applies the access token, reloads the user from `/users/me`, enables `X-Dev-Bypass` in non-prod, then opens the role landing page (`user`/`moderator` → `/posts`, `creator` → `/creator/tiers`, `admin` → `/admin/users`). The JWT carries only `user`/`admin`; the selected role is granted in `user_roles` and returned as `user.devRole` before reload. The dev token is memory-only, so a full browser refresh loses the session. Enable the flag in `.env` and restart the frontend container.
- All module API calls go through `frontend/src/api/modules.js` and the shared Axios client; do not duplicate endpoint URLs in page components.
- Module pages use existing React patterns: functional components, React Router, `useTranslation`, `PageState`, `Pagination`, local component state, `Modal`/`ConfirmDialog`/`StatusDialog` for forum actions, and `ConfirmButton` for legacy/non-forum flows. Header grouping is defined in `frontend/src/config/navigation.js`. There is no React Query, React Hook Form, Tailwind, or Tiptap setup in this build.
- `npm run build` is the only static frontend check; it runs CRA's ESLint plugin. There is no separate frontend lint script or CI pipeline.

## 4. Endpoint matrix

All paths below are relative to `/api/v1` unless stated otherwise.

Legend: **Public** = no auth; **Auth** = any logged-in user; **Verified** = authenticated with verified, non-blocked account; **Creator/Admin** = role-gated; **Owner** = ownership checked in service.

### 4.1 Platform primitives

| Method | Path | Access | Purpose | Source |
|---|---|---|---|---|
| GET | `/health` | Public | API liveness; path is outside `/api/v1` | `backend/src/app.js:33` |
| GET | `/docs.json` | Public | Generated OpenAPI 3 document | `backend/src/routes.js:25` |
| POST | `/payments/webhook` | Stripe signature | Raw-body webhook; dedupes and emits `stripe.<type>` | `backend/src/modules/payments/webhook.js:12` |
| POST | `/uploads/presign` | Auth, strict rate | Presigned direct-to-S3 PUT | `backend/src/modules/uploads/uploads.routes.js:10` |
| GET | `/notifications` | Auth | Paginated notifications, `?unread=1` | `backend/src/modules/notifications/notifications.routes.js:12` |
| GET | `/notifications/unread-count` | Auth | Unread count | `backend/src/modules/notifications/notifications.routes.js:16` |
| POST | `/notifications/read` | Auth | Mark selected or all notifications read | `backend/src/modules/notifications/notifications.routes.js:19` |

### 4.2 Auth and users

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | `/auth/register` | Public, auth rate | Register, send verification email, sign in |
| POST | `/auth/login` | Public, auth rate | Sign in by email or username |
| POST | `/auth/refresh` | Public cookie, auth rate | Rotate refresh cookie and issue access token |
| POST | `/auth/logout` | Public cookie | Revoke current refresh token |
| POST | `/auth/logout-all` | Auth | Revoke all refresh tokens for user |
| POST | `/auth/verify-email` | Public, auth rate | Consume emailed token |
| POST | `/auth/resend-verification` | Auth, strict rate | Resend verification email |
| POST | `/auth/forgot-password` | Public, auth rate | Email reset link; constant response |
| POST | `/auth/reset-password` | Public, auth rate | Set new password with token |
| POST | `/auth/change-password` | Auth, auth rate | Change password and sign out other devices |
| GET | `/users/me` | Auth, not banned | Own profile |
| PATCH | `/users/me` | Auth, not banned | Display name, bio, skin, landing page |
| PATCH | `/users/me/settings` | Auth, not banned | Language, country, birth date, tutorial flag |
| PUT | `/users/me/avatar` | Auth, strict rate | Set avatar from uploaded storage key |
| DELETE | `/users/me` | Auth, password | Soft-delete account and start retention |
| GET | `/users/:username` | Public | Public profile |

Source: `backend/src/modules/auth/auth.routes.js`, `backend/src/modules/users/users.routes.js`.

### 4.3 M4 — tiers, subscriptions, items, purchases, tips

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/tiers` | Public | List tiers, `?creator_id=`, paginated |
| GET | `/tiers/:id/access` | Auth | `hasAccess` based on ownership/active subscription |
| POST | `/tiers` | Creator, verified, strict | Create tier |
| PUT | `/tiers/:id` | Owner/Admin, verified | Update tier |
| DELETE | `/tiers/:id` | Owner/Admin, verified | Delete; 409 if active subscribers or history |
| POST | `/subscriptions` | Verified, strict | Subscribe; mock charge required to succeed |
| GET | `/subscriptions/me` | Auth | Paginated own subscriptions, optional `?status=` |
| PATCH | `/subscriptions/:id/cancel` | Owner, verified, strict | Cancel; access remains until `endDate` |
| GET | `/items` | Public | List marketplace items, `?creator_id=`, `?item_type=` |
| POST | `/items` | Creator/Admin, verified, strict | Create item |
| PUT | `/items/:id` | Owner/Admin, verified | Update item |
| DELETE | `/items/:id` | Owner/Admin, verified | Delete item |
| POST | `/purchases` | Verified, strict | Buy item; returns `{ purchase, charge }` |
| GET | `/purchases/me` | Auth | Paginated own purchases |
| GET | `/purchases/quote` | Auth, strict | Preview converted amount, fee, currency and route from `amount`, `currency`, `sourceCurrency`, `country` |
| POST | `/tips` | Verified, strict | Tip creator; returns `{ tip, charge }` |

Sources: `backend/src/modules/{tiers,subscriptions,items,purchases,tips}`.

### 4.4 M5 — posts and feed

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/posts` | Public/Auth | Paginated posts, `?authorId=`, `?sort=relevance`; hidden posts filtered by actor |
| POST | `/posts` | Verified, strict | Create post; optional `contentId`/`artworkId` must exist |
| GET | `/posts/:id` | Public/Auth | Single post; hidden posts visible only to author/moderators/scoped owners |
| PUT | `/posts/:id` | Owner/Admin, verified | Edit content/media only |
| DELETE | `/posts/:id` | Owner/Admin, verified | Delete post |
| GET | `/feed` | Public/Auth | Paginated feed; `?sort=relevance` affects signed-in users |

Sources: `backend/src/modules/posts`, `backend/src/modules/feed`.

### 4.5 M6 — forum

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/forum/categories` | Public | Paginated category list; cached 60s |
| POST | `/forum/categories` | Verified, strict | Create category; creator becomes scoped `forum_owner`; audited |
| PUT | `/forum/categories/:id` | Owner/Scoped forum moderator/Global moderator/Admin, verified | Update category |
| DELETE | `/forum/categories/:id` | Owner/Admin, verified | Leave/remove forum; promotes longest-serving moderator or requires `confirm: true` to delete ownerless forum |
| POST | `/forum/categories/:id/leave` | Owner, verified | Same owner-exit rules |
| POST | `/forum/categories/:id/moderators` | Owner/Scoped forum moderator/Admin, verified | Assign scoped forum moderator |
| DELETE | `/forum/categories/:id/moderators/:userId` | Owner/Scoped forum moderator/Admin, verified | Revoke scoped forum moderator |
| GET | `/forum/threads` | Public | Paginated thread list/search; hidden threads visible only to moderators/scoped owners |
| POST | `/forum/threads` | Verified, strict | Create thread in existing category |
| GET | `/forum/threads/:id` | Public/Auth | Single thread; hidden thread visible only to creator, moderators and scoped owners |
| PATCH | `/forum/threads/:id/moderate` | Moderator/Post moderator/Scoped forum moderator or owner/Admin | Hide/remove/pin/lock; syncs linked feed post |
| PUT | `/forum/threads/:id` | Owner/Scoped forum moderator/Global moderator/Admin, verified | Edit thread |
| DELETE | `/forum/threads/:id` | Owner/Scoped forum moderator/Global moderator/Admin, verified | Delete thread; audited |

Source: `backend/src/modules/forum`.

### 4.6 M8 — admin ads and public ads

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/admin/ads` | Admin | Paginated ads, `?status=` |
| GET | `/admin/ads/:id` | Admin | Get one ad |
| POST | `/admin/ads` | Admin, strict | Create ad; audited; `mediaUrl` must be http(s) |
| PUT | `/admin/ads/:id` | Admin | Update ad; audited; expired active ads become `ended` |
| DELETE | `/admin/ads/:id` | Admin | Delete ad; audited |
| PATCH | `/admin/users/:id/status` | Admin | Set `accountStatus`; cannot change own status or remove last admin |
| GET | `/admin/users/:id/roles` | Admin | List active role grants |
| POST | `/admin/users/:id/roles` | Admin | Grant role; post moderator eligibility floors are 30 days and 50 approved posts |
| DELETE | `/admin/users/:id/roles` | Admin | Revoke role; blocks last admin; handles forum-owner exit rules |
| GET | `/ads/active` | Public | Ads with `status=active` inside date window; cached 30s |

| GET | `/admin/dashboard/overview` | Admin | Ad/report/request KPI aggregates within a date range |
| GET | `/admin/dashboard/ads/performance` | Admin | Paginated ad impressions, clicks, and CTR |
| GET | `/admin/dashboard/reports` | Admin | Report signal groups by day/category/status/target type |
| GET | `/admin/dashboard/errors` | Admin | Paginated request error log, `?statusMin=` filter |
| POST | `/ads/:id/events` | Optional auth | Record impression/click with anonymous `acg_vid` visitor cookie and daily dedupe |

Ad status values are `draft`, `active`, `paused`, `ended`. Dashboard raw ad events use the daily dedupe key `(ad_id, event_type, visitor_key, event_day)`, and request metrics normalize numeric IDs/UUIDs to `:id`/`:uuid`.

Sources: `backend/src/modules/admin`, `backend/src/modules/ads`, `backend/src/services/requestMetrics.js`.

### 4.6b Moderation

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | `/moderation/reports` | Verified | Report content; audited |
| GET | `/moderation/reports` | Moderator/Post moderator/Scoped forum moderator or owner/Admin | Paginated report queue, `?status=`; scoped actors see only their forum targets |
| PATCH | `/moderation/reports/:id` | Moderator/Post moderator/Scoped forum moderator or owner/Admin | Review, resolve or dismiss; audited and notifies reporter |
| PATCH | `/moderation/posts/:id` | Moderator/Post moderator/Scoped forum moderator or owner/Admin | Hide/unhide/remove/pin/lock; syncs linked forum thread |
| GET | `/moderation/moderators` | Moderator/Post moderator/Scoped forum moderator or owner/Admin | List global post moderators and scoped forum moderators |

Source: `backend/src/modules/moderation`.

### 4.7 Skins

Canonical paths:

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/skins` | Public | Paginated skin items; cached 30s |
| PUT | `/users/me/skin` | Verified | Apply owned skin item |
| DELETE | `/users/me/skin` | Verified | Reset to default skin |

Nuance: the same router is mounted at both `/skins` and `/users/me/skin` (`backend/src/routes.js:9-10`), so all three handlers are reachable under both bases. Treat the table above as canonical for clients and docs.

Source: `backend/src/modules/skins`.

### 4.8 Dev-only API

Mounted only when `NODE_ENV !== 'production'` (`backend/src/routes.js:23`).

| Method | Path | Purpose |
|---|---|---|
| POST | `/dev/token` | Mint a real dev JWT (`user`/`admin` only) and grant the selected `user`/`creator`/`moderator`/`admin` role in `user_roles`; finds/creates `dev_{role}` users |
| GET | `/dev/info`, `/dev/deps`, `/dev/cache-demo` | Environment, dependency probes, cache demo |
| GET | `/dev/admin-only`, `/dev/owned/:ownerId` | Access-control probes |
| POST | `/dev/password`, `/dev/agegate` | Password hashing and age-gate probes |
| POST | `/dev/uploads/verify` | Upload key ownership probe |
| POST | `/dev/notify` | Notification probe (`requireAuth`) |
| POST / GET | `/dev/audit` | Audit write/list probes (`requireAuth`) |
| POST | `/dev/slug`, `/dev/sanitize`, `/dev/search-query` | Text utility probes |
| GET | `/dev/i18n` | Translation lookup probe |
| POST/GET | `/dev/tags/set`, `/dev/tags`, `/dev/tags/search` | Tag probes |
| POST | `/dev/moderation`, `/dev/fx`, `/dev/translate`, `/dev/mail` | External-service probes; may return 503 when unconfigured |

This API can mint tokens for `user`, `creator`, `moderator`, and `admin`; scoped roles are granted through admin/forum APIs. It must never be exposed in production.

## 5. Data model map

Models live in `backend/src/db/models/*.model.js` and are auto-loaded by `backend/src/db/models/index.js`. `backend/src/db/modelBase.js` maps model `id` to the schema primary key via `options.pk`, enables timestamps, and sets `paranoid: false`. Snake_case column names come from Sequelize's global `underscored` setting in `backend/src/db/index.js`; soft delete is not used, so status columns are authoritative.

| Model group | Models | Notes |
|---|---|---|
| Identity/session | `User`, `RefreshToken`, `EmailVerification`, `PasswordReset`, `Role`, `UserRole` | `User.role` is legacy `user`/`admin`; `Role`/`UserRole` hold global and scoped grants with optional eligibility JSON |
| Audit/notification/tags | `AuditLog`, `Notification`, `Tag`, `Tagging` | Audit is best-effort; notifications feed Socket.io events; taggings are polymorphic |
| M4 money/creator | `SubscriptionTier`, `UserSubscription`, `MarketplaceItem`, `Purchase`, `Tip` | `Purchase`/`Tip` store MYR base amounts and platform fees; tips use a dedicated `Tip` table |
| M5 social | `FeedPost`, `FeedSuggestion` | `FeedPost.contentId`/`artworkId` are optional FKs validated on write |
| M6 forum | `ForumCategory`, `ForumThread` | Thread belongs to category and creator; category has `ownerId`; both support moderation state |
| Moderation | `Report` | Polymorphic report target with status, reviewer and resolution note |
| M8 ads | `AdPost` | `adminId` references the creating admin |

The database schema contains additional tables from the broader platform spec (content, chapters, artwork, reports, messaging, comments, likes, follows, shares, commissions, forum replies) that do **not** currently have mounted API modules. See [ERD changes](../backend/docs/ERD_changes.md) for the additive schema history.

Do not rename tables or columns. Additive migrations belong in `backend/src/db/migrations/`, run by `npm run migrate`.

## 6. Shared services and integrations

| Service file | Behavior |
|---|---|
| `backend/src/services/payments.js` | Mock-first `quote()`/`charge()`; currencies `MYR,USD,SGD,JPY,EUR`; JPY zero-decimal; configurable platform fee via `PLATFORM_FEE_PERCENT` / `STRIPE_PLATFORM_FEE_PERCENT`, default 6%, exposed as `stripe.feeAmount`; routes `local-my`, `apac`, `global`; deterministic failure when base amount minor ends in `13` or explicit fail flag; refs `mock_<timestamp>_<random>` |
| `backend/src/services/cache.js` | Redis client plus `getJSON`/`setJSON`/`del`/`wrap`; best-effort degradation if Redis is down |
| `backend/src/services/events.js` | In-process event emitter used by webhook and lifecycle listeners |
| `backend/src/services/storage.js` | S3-compatible presign and object-key helpers; browser URLs must be signed against `S3_PUBLIC_ENDPOINT` |
| `backend/src/services/mail.js` | Nodemailer transport plus queued template mail |
| `backend/src/services/notify.js` | DB notification + Socket.io emit + optional queued email |
| `backend/src/services/push.js` | Push helper; device-token delivery path is not fully integrated |
| `backend/src/services/audit.js` | Best-effort admin/system audit records |
| `backend/src/services/fx.js` | FX fetch/cache with stale fallback; refreshed by `fx` queue |
| `backend/src/services/translate.js` | DeepL translate with cache; 503 when unconfigured |
| `backend/src/services/moderation.js` | Local blocklist text check; image check is effectively a stub |
| `backend/src/services/tags.js` | Polymorphic tag set/get/search |
| `backend/src/services/geoip.js` | Optional GeoIP lookup |
| `backend/src/services/stripe.js` | Lazy Stripe client plus connect/checkout/webhook helper functions; webhook verification is mounted, but no API route calls the checkout/connect helpers yet |

Payment accounting rule: marketplace prices are treated as MYR base amounts. `Purchase.amount`, `Purchase.currency`, and `Tip.amount` record MYR base plus fee metadata; regional currency conversion affects `amountCharged` in the charge result, not stored base amounts.

## 7. Dev tester surfaces

Both pages are served from the API origin and are non-production only.

| URL | Files | Use |
|---|---|---|
| `/dev` | `backend/src/modules/devtools/public/{index.html,app.js,style.css}` | Shared-module tester: deps, cache, errors, access control, uploads, notifications, audit, text/search/i18n/slug/tags, moderation/FX/translate/mail, socket, and module smoke checks |
| `/dev/deliverables.html` | `backend/src/modules/devtools/public/{deliverables.html,deliverables.js,style.css}` | Endpoint deliverables tester: manual cards for delivered endpoints including role grants, moderation and notifications, saved IDs, 7-check smoke suite, PASS/FAIL evidence copy |

Typical flow:

1. Start the dev stack: `bash scripts/dev.sh up` or `bash scripts/dev.sh upd`.
2. Open `http://localhost:5000/dev/` or `http://localhost:5000/dev/deliverables.html`. The bare `/dev` path redirects to `/dev/`.
3. Mint a role token with **Mint token**; it is stored in browser `localStorage` under `acg_dev_token`.
4. Run individual cards or the bundled checks.
5. Use `GET http://localhost:5000/api/v1/docs.json` for the machine-readable API list.

The tester helpers automatically send `X-Dev-Bypass: 1` so the smoke suite does not hit `rate.strict` in development. If all port-5000 paths return connection reset, inspect `bash scripts/dev.sh logs backend`; a `MODULE_NOT_FOUND` after a dependency change means the anonymous `node_modules` volume is stale, so run `bash scripts/dev.sh rebuild` and retry.

## 8. Verification

### 8.1 Commands

Install dependencies once in each package if `node_modules` is missing or stale:

```bash
cd backend && npm ci
cd ../frontend && npm ci
```

From `backend/`:

```bash
npm test                              # unit/app tests; DB-backed suites are skipped
npm test -- --runInBand               # deterministic local run
npm run lint                          # eslint src
npm run migrate                       # Umzug migrations
```

Run DB-backed suites inside the backend container so the dev env is loaded:

```bash
docker compose -f docker-compose.dev.yml exec -T -e ACG_TEST_DB=dev backend npm test -- --runInBand
```

Host-side `npm run test:integration` does not load the dev env and fails env validation. The container command targets the dev database and creates temporary users plus related rows. Cleanup in `backend/tests/helpers/db.js` force-deletes rows owned by those generated users and their related forum/report/notification/audit rows; do not point it at data you want to keep.

From repo root:

```bash
bash scripts/dev.sh up                # foreground stack
bash scripts/dev.sh upd               # detached stack
bash scripts/dev.sh rebuild           # up --build -V; use after package.json changes
bash scripts/dev.sh health
bash scripts/dev.sh logs backend --tail 100 --no-follow
bash scripts/dev.sh logs worker --tail 100 --no-follow
bash scripts/wsl-doctor.sh --no-fix
docker compose -f docker-compose.dev.yml --env-file .env config --quiet
```

Frontend:

```bash
cd frontend
npm start
CI=true npm test -- --watchAll=false
npm run build
```

There is no frontend lint script and no CI configuration in the repo; `npm run build` includes CRA's ESLint check.

### 8.2 Host-side tests against dev containers

When running Jest from the host while MySQL/Redis run in Docker, map the root `.env` names to backend names without printing values:

```bash
export DB_HOST=127.0.0.1
export DB_PORT="$MYSQL_HOST_PORT"
export DB_NAME="$MYSQL_DATABASE"
export DB_USER="$MYSQL_USER"
export DB_PASSWORD="$MYSQL_PASSWORD"
export REDIS_URL="redis://127.0.0.1:${REDIS_HOST_PORT}"
export REDIS_PASSWORD="$REDIS_PASSWORD"
export S3_ACCESS_KEY="${S3_ACCESS_KEY_ID:-$S3_ACCESS_KEY}"
export S3_SECRET_KEY="${S3_SECRET_ACCESS_KEY:-$S3_SECRET_KEY}"
```

### 8.3 Last known results

| Check | Result |
|---|---|
| `cd backend && npm test -- --runInBand` | PASS — 5 suites, 30 tests; 10 suites/30 DB tests skipped by design |
| `docker compose -f docker-compose.dev.yml exec -T -e ACG_TEST_DB=dev backend npm test -- --runInBand` | PASS — 16 suites, 65 tests |
| `cd backend && npm run lint` | PASS with warning — 0 errors, 1 pre-existing warning (`services/notify.js:6`) |
| `cd frontend && CI=true npm test -- --watchAll=false` | PASS — 21 suites, 61 tests |
| `cd frontend && npm run build` | Compiled successfully with CRA ESLint plugin |
| `git diff --check` | PASS — no output |
| Fresh schema + seed load in isolated DB | PASS — `users=2000`, `roles=7`, `user_roles=2536`, `post_moderators=4`, `forum_moderators=8`, `forum_owners=8`, `forum_posts=25` |
| Static serving of `/dev/deliverables.html` and `/dev/deliverables.js` | Earlier verification: HTTP 200 |
| Deliverables tester smoke suite | Earlier ad-hoc jsdom verification: 7 passed, 0 failed; suite updated with role/report/notification checks but not re-driven headlessly |
| `curl http://localhost:5000/dev` | Earlier verification: HTTP 301 to `/dev/`; `/dev/` returns HTTP 200 |
| Dev/prod compose config validation | Earlier verification: valid; prod requires all `:?` environment variables to be supplied |
| Markdown relative-link check | Earlier verification: 7 markdown files, 0 broken links |
| Browser click-through of both tester pages | Not automated in repo |
| Browser click-through of frontend module pages | Not automated in repo |

Jest uses `forceExit: true` because Redis/Socket handles remain open; this is a known tradeoff, not a test failure.

## 9. Drift, gaps, and safe assumptions

### 9.1 Document vs implementation drift

| Older statement | Current implementation |
|---|---|
| `AGENT_GUIDELINE.md` expects `MOCK_AUTH=true` + `X-Mock-User-Id`/`X-Mock-Role` | Real JWT auth; dev tokens via `POST /api/v1/dev/token`; no `MOCK_AUTH` handling |
| Guideline response envelope `{ success: true, data }` | `{ data, meta? }` and `{ error: { code, message, requestId } }` |
| Guideline route prefix `/api` | `/api/v1` |
| Dockerfile/compose default `REACT_APP_API_URL=/api` | Corrected to `/api/v1` to match the backend mount |
| Guideline ad status includes `expired` | Code uses `draft`, `active`, `paused`, `ended` |
| Guideline tips auto-create a `MarketplaceItem` | Dedicated `Tip` model/table exists and is used |
| Guideline says Purchase has no currency column | Migration adds `currency` and `platform_fee`; services still store MYR base |
| `README.md:432` says `app.set('trust proxy', 2)` | `backend/src/app.js:16` uses `1` |
| `README.md:432` and `STACK.md:26` imply shared Redis-backed rate limiting | `rate-limit-redis` is installed but `backend/src/middleware/rateLimit.js` configures no store; limits are process-local |
| `README.md:433` and `docker-compose.dev.yml:29` reference `S3_FORCE_PATH_STYLE` | `backend/src/services/storage.js:7` hardcodes `forcePathStyle: true`; no such env var is parsed |
| Services table previously said "6% platform fee" | Default remains 6%, but it is configurable via `PLATFORM_FEE_PERCENT` / `STRIPE_PLATFORM_FEE_PERCENT` |
| Stripe checkout/connect flows described as absent | Helper functions exist in `backend/src/services/stripe.js`; no API route calls them |
| `README.md:435` says sharp, translation, email and FX all use BullMQ | Worker only registers `mail`, `retention`, and `fx` (`backend/src/worker.js:7-11`) |
| Older modelBase wording implied soft delete | `backend/src/db/modelBase.js:9` sets `paranoid: false`; underscores come from `backend/src/db/index.js:10` |
| Validation spec lists many modules/checks | Many remain outside current scope and unimplemented |

### 9.2 Known gaps

- Frontend module pages are functional but partial: they use existing components/local state, not React Query/RHF/Tailwind; i18n strings are machine-written and need native review; no browser automation covers them yet.
- Stripe webhook verifies, dedupes, and emits events, but no `stripe.*` consumers are registered.
- Socket server exists, but no module handlers are registered.
- Push delivery is present as a helper but not integrated end-to-end.
- Several schema tables have no API surface yet.
- Optional integrations (DeepL, Stripe, Firebase, GeoIP, image moderation) return 503/no-op until configured.
- No CI, no frontend lint script, no end-to-end browser automation.
- Validation spec sign-off sheet is blank; use the module status summary in section 1 for a coarse delivered/partial/planned view, not formal acceptance.
- Dev/OAuth-style token minting is intentionally powerful; keep it non-production only.
- Anonymous dev `node_modules` volumes can survive dependency changes and crash startup; `bash scripts/dev.sh rebuild` is the documented recovery.

### 9.3 Safe assumptions for future work

- If a route needs a buyer/actor id, take it from `req.user.id`, never from the request body.
- Paid writes must use `requireVerifiedEmail` and transactional services for money/state changes.
- A failed mock purchase still creates a `Purchase` row with `paymentStatus='failed'`; a failed subscription creates no active subscription.
- `endDate > startDate` is enforced for ads; `status=active` alone is not enough for `/ads/active`.
- Skin ownership means a `Purchase` with `paymentStatus='paid'` for that `MarketplaceItem`.
- Last-admin protection is enforced on role revoke, status change and deletion with `409 LAST_ADMIN_PROTECTED`.
- Forum owner exit promotes the longest-serving scoped moderator, or requires `confirm=true` before deleting an ownerless forum (`409 FORUM_WITHOUT_OWNER`).
- Hidden posts/threads are visible to their author, global moderators/admins, and scoped forum moderators/owners; anonymous and unrelated users get a 404.
- Self-tips return `422 SELF_TIP` even when the target account is not a creator; the self-check runs before the creator-role check.
- Rate limits are process-local in the current build; do not assume multi-replica enforcement.
- Never expose `/dev*` in production and never add a production auth bypass.

## 10. Safe extension rules for agents

1. Add new API functionality as a module triad under `backend/src/modules/<name>/`: `*.routes.js`, `*.schema.js`, `*.service.js`.
2. Register the router with one line in `backend/src/routes.js`.
3. Register documented paths with `openapi.register(...)` so `/api/v1/docs.json` stays accurate.
4. Use existing middleware: `validate`, `pagination`, `cacheResponse`, `requireAuth`, `requireRole`, guards, and `rate.strict`.
5. Put ownership and business rules in services, not controllers/routes.
6. Add Jest coverage in `backend/tests/modules/`; DB-backed suites must honor the `ACG_TEST_DB=dev` pattern.
7. Add or update a card/check in `backend/src/modules/devtools/public/deliverables.js` when adding an endpoint.
8. Update the endpoint matrix in this file in the same change.
9. Keep migrations additive; update `backend/docs/ERD_changes.md` if schema changes.
10. If dependencies change, run `bash scripts/dev.sh rebuild` locally and note the need to rebuild images on deploy.
11. If frontend routes, guards, translations, or API wrappers change, update `frontend/src/App.js`, `Layout.js`, `i18n/modules.js`, `api/modules.js`, and this handoff together.
12. Do not commit secrets, `.env`, generated lockfile churn unrelated to the change, or large generated `build/` output.

PR checklist for handoff quality:

- [ ] Backend routes registered in `backend/src/routes.js` and OpenAPI registration updated.
- [ ] Backend tests added/updated; integration DB impact understood.
- [ ] Dev tester card/check updated for new or changed endpoints.
- [ ] Frontend route/nav/i18n/API wrapper updated where applicable.
- [ ] Migration and ERD note added if schema changed.
- [ ] This handoff's endpoint matrix, commands, drift table, and last-known results updated.
- [ ] Link check and `git diff --check` pass.

If a conflict appears between the assignment guideline, validation spec, docs, and source code, report it explicitly and follow the source code until a human decides otherwise.

## Appendix A — quick file map

| Path | Why it matters |
|---|---|
| `backend/src/app.js` | Middleware order, dev static mount, raw webhook, health |
| `backend/src/routes.js` | Authoritative mounted module list |
| `backend/src/config/env.js` | Env validation and aliases; never print resolved values |
| `backend/src/middleware/*` | Auth, validation, pagination, cache, rate limits, errors |
| `backend/src/services/*` | Shared business/integration layer |
| `backend/src/queues/*` / `backend/src/worker.js` | Actual queue processors and schedules |
| `backend/src/sockets/*` | Socket.io server and per-user rooms |
| `backend/src/db/index.js` / `modelBase.js` | Sequelize global conventions and PK mapping |
| `backend/src/db/models/*` | Sequelize model definitions |
| `backend/src/db/migrations/*` | Umzug migrations |
| `backend/src/modules/*` | API modules including dev tools |
| `backend/tests/**` | Unit and integration suites; integration cleanup is destructive to generated users |
| `frontend/src/App.js` | Authoritative SPA route map and guards |
| `frontend/src/components/*` | Shared layout, role/page/list-state components, one-click dev role-login panel |
| `frontend/src/auth/useDevRoleLogin.js` | Dev token login, role landing routes, busy/error state |
| `frontend/src/api/client.js` | Auth token, refresh, dev bypass, error helpers |
| `frontend/src/api/modules.js` | Canonical frontend module endpoint wrappers |
| `frontend/src/i18n/*` | Four-locale translation resources |
| `scripts/dev.sh` | Dev stack operations; `rebuild` is the dependency-change recovery path |
| `docker-compose.dev.yml` / `docker-compose.prod.yml` | Runtime topology and environment injection |
| `frontend/Dockerfile` / `frontend/nginx.conf` | Build args, SPA fallback, `/api/` proxy |

## Appendix B — related documents

- [README](../README.md) — onboarding and everyday commands; some convention lines are stale, see section 9.1.
- [Agent implementation guideline](../AGENT_GUIDELINE.md) — original assignment scope; not as-built truth. Tracked and updated for the known service/forum/report drift.
- [Stack notes](./STACK.md) — library/difficulty inventory and intent; not as-built truth.
- [Validation specification](./ACG%20Platform%20Module%20Validation%20Specification.md) — acceptance backlog; sign-off sheet is blank.
- [Windows/WSL2 runbook](./WINDOWS_WSL2.md) — local setup details.
- [ERD changes](../backend/docs/ERD_changes.md) — additive schema history.
