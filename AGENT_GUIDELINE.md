# ACG Content Platform: Agent Implementation Guideline

Audience: AI coding agents (and humans) implementing the assigned modules.
For the current as-built implementation, read **[Documentation/PRODUCT_AGENT_HANDOFF.md](Documentation/PRODUCT_AGENT_HANDOFF.md)** first; it records where this guideline and the repo have drifted.
Read this whole file before writing code. If something here conflicts with the existing repo, **the repo's existing conventions win**; report the conflict instead of silently changing either.

---

## 1. Project context

ACG (Anime, Comic, Games) community platform: art gallery, comic/novel reader, creator subscriptions, social feed, forums, reporting, admin tools.

- **Backend:** Node.js + Express REST API
- **Frontend:** React
- **Database:** MySQL in Docker (dev on Windows WSL2 + Docker Desktop, inspected with DBeaver). The data dictionary lists PostgreSQL-style types; use the MySQL-compatible equivalent (`VARCHAR(n)`, `TEXT`, `DECIMAL(10,2)` for `NUMERIC`, `DATETIME/TIMESTAMP`, `FLOAT` for `REAL`, `INT AUTO_INCREMENT` for ids).
- **Schema:** 15 original tables (User, Content, Chapter, ArtworkPost, SubscriptionTier, UserSubscription, MarketplaceItem, Purchase, FeedPost, FeedSuggestion, PersonalMessaging, ForumCategory, ForumThread, Report, AdPost) plus additive `roles`/`user_roles` tables and moderation columns on existing report, post and forum tables. Do not rename tables or columns.

## 2. Scope

### In scope (this guideline)

| Item | Tables |
|---|---|
| **M4** Creator Subscription & Marketplace | SubscriptionTier, UserSubscription, MarketplaceItem, Purchase |
| **M5** Social Microblogging & Feed | FeedPost, FeedSuggestion |
| **M6** Game & Anime Forum Hub | ForumCategory, ForumThread |
| **M8** Admin System (ads, user status) | AdPost, User (`account_status`, `role`) |
| **Extra:** Profile Skins | User.profile_skin, MarketplaceItem (`item_type='skin'`), Purchase |
| **Extra:** Multi-currency payment gateway routing (mock-first) | Purchase.external_gateway_ref |

### Out of scope (do NOT build or modify)

M1 User Profile/Localization, M2 Comic & Novel Reader, M3 Artwork Portfolio, customisable landing page, personal messaging, LLM integration, live streaming, physical merchandise, 3D engines.
Reporting/moderation was originally listed here but is now delivered in this branch; see `Documentation/PRODUCT_AGENT_HANDOFF.md` for the as-built contract. Where you depend on out-of-scope modules, use existing primitives rather than building them here.

### Potentials (stretch only; do NOT start until all core items pass tests)

1. Comments and re-shares on FeedPost (needs new `Comment` and `Share` tables; update UML + ERD in the same change).
2. A dedicated `Skin` table instead of using MarketplaceItem.
3. Complete Stripe test-mode lifecycle wiring (subscriptions/purchases/tips end-to-end, webhook consumers, frontend opt-in UX). Opt-in Stripe config/connect/tip-checkout foundations now exist; do not claim full Stripe parity.

If you do a potential, say so explicitly in your handoff report.

## 3. Git rules (current practice)

- **All current work continues on the current branch (`Cl3-branch`). Never commit to or merge into `main`.**
- Historical assignment branches were `feature/mock-deps`, `feature/m4-subscription`, `feature/m5-feed`, `feature/m6-forum`, `feature/m8-admin`, `feature/payments`, and `feature/skins`; they are not merge targets now.
- Keep the current branch up to date before continuing work; do not switch to `dev` as a target branch.
- Small commits, message format: `m4: add tier CRUD endpoints`.
- One agent owns one module. Do not edit another module's files. The only shared files you may touch are the router index and `schema.sql` (see 6.2); keep those edits minimal and additive.

## 4. Auth (legacy "mock layer" removed)

- No `MOCK_AUTH`, `X-Mock-User-Id`, or `X-Mock-Role` exists in the implementation.
- Access tokens are JWT bearer tokens: `Authorization: Bearer <token>`; dev tokens can be minted with `POST /api/v1/dev/token`.
- `X-Dev-Bypass: 1` is a development-only helper and must never alter production auth.
- Route guards are `requireAuth`, `requireRole(...)`, and `optionalAuth`. Account guards enforce verified/banned states.

## 5. Global conventions

### 5.1 Response format
```json
{ "data": {}, "meta": { "page": 1, "limit": 20, "total": 0, "hasMore": false } }
{ "error": { "code": "VALIDATION", "message": "...", "requestId": "...", "details": [] } }
```
There is no top-level `success` field.

### 5.2 Status codes
`200` ok, `201` created, `400` validation, `401` not authenticated, `403` wrong role / not owner, `404` not found, `409` conflict (e.g. deleting a tier with active subscribers), `422` business rule failure, `500` unexpected.

### 5.3 Rules for every endpoint
- Validate all input server-side (types, lengths, required fields). Reject unknown enum values.
- Parameterised queries only. No string-concatenated SQL.
- Ownership checks: update/delete allowed for the owner, scoped forum moderator/owner, global moderator/post moderator where applicable, **or** an admin. JWT carries only `user`/`admin`; effective roles come from `user_roles`.
- Never return `passwordHash`.
- Suspended or banned users (`accountStatus != 'active'`) cannot create content, subscribe, or purchase.
- All routes are mounted under `/api/v1` and use camelCase request/response fields.
- Paginate list endpoints: `?page=1&limit=20` (default 20, max 100), return `{ data, meta }` with `meta.total` covering all entries. For the feed, `limit` and `meta.total` include interleaved ads.
- Set `createdAt` / `updatedAt` in the data layer; do not trust client values.

### 5.4 Suggested layout (follow the repo's existing structure if different)
```
src/
  routes/        index.js, tiers.js, subscriptions.js, items.js, purchases.js, posts.js, feed.js, forum.js, admin.js, skins.js
  controllers/
  services/      payments.js (mock charge service), stripe.js (partial helpers)
  middleware/    auth.js, validate.js, errorHandler.js
  db/            pool.js
tests/
```
Each module registers its router in `routes/index.js` with one line.

## 6. Module specifications

Role legend: **Auth** = any logged-in user, **Creator** = `creator` grant, **Moderator** = global `moderator` or `post_moderator` grant, **Forum Moderator/Owner** = scoped `forum_moderator`/`forum_owner` grant, **Admin** = `admin` grant, **Public** = no login. JWT carries only `user`/`admin`; `users.role` is legacy display. Model field lists below are database column names; API request/response bodies use the camelCase equivalents documented in `Documentation/PRODUCT_AGENT_HANDOFF.md`.

### 6.1 M4: Creator Subscription & Marketplace

**SubscriptionTier**: `tier_id, creator_id, tier_name, price, benefits, billing_cycle, created_at, updated_at`

| Function | Endpoint | Who | Notes |
|---|---|---|---|
| Create Tier | `POST /api/v1/tiers` | Creator | `creatorId` from `req.user`; `price >= 0`; `billingCycle` in `monthly`/`yearly` |
| Retrieve Tier Access | `GET /api/v1/tiers/:id/access` | Auth | Returns `{ hasAccess }` true if the user has an `active` UserSubscription for that tier (or owns it) |
| List tiers | `GET /api/v1/tiers?creatorId=` | Public | |
| Update Tier Pricing | `PUT /api/v1/tiers/:id` | Owner/Admin | Price change applies to future billing only |
| Delete Tier | `DELETE /api/v1/tiers/:id` | Owner/Admin | `409` if active subscribers exist |

**UserSubscription**: `subscription_id, user_id, tier_id, status, start_date, end_date`
- `POST /api/v1/subscriptions` (Auth) body `{ tierId }`: charge through `backend/src/services/payments.js` (section 7); on success create row with `status: 'active'`, `startDate: now`, `endDate` by billing cycle. A user cannot hold two active subscriptions to the same tier (`409`).
- `GET /api/v1/subscriptions/me`, `PATCH /api/v1/subscriptions/:id/cancel` (owner): sets `status='cancelled'`, access stays until `end_date`.

**MarketplaceItem**: `item_id, creator_id, item_name, description, price, item_type, media_url, created_at, updated_at`
- `item_type` values: `commission`, `skin`, `tip`, `other`.
- `POST/GET/PUT/DELETE /api/v1/items` (Creator creates; owner/admin updates/deletes; Public reads). Admin may create `skin` items.

**Purchase**: `purchase_id, user_id, item_id, amount, payment_status, external_gateway_ref, purchased_at`
- `POST /api/v1/purchases` (Auth) body `{ itemId, currency?, country? }`: charge through `backend/src/services/payments.js`, store `paymentStatus` (`paid` | `failed` | `pending`) and `externalGatewayRef`.
- `GET /api/v1/purchases/me`.
- Tipping: `POST /api/v1/tips` body `{ creatorId, amount, currency }`. A dedicated `Tip` row is created; no MarketplaceItem is auto-created. Failed charges persist a Tip with `paymentStatus: 'failed'`.
- Store `Purchase.amount` in MYR (base currency). The schema now also has `currency` and `platform_fee`; conversion affects the charge result, not the stored base amount.

### 6.2 M5: Social Microblogging & Feed

**FeedPost**: `post_id, author_id, content_id (nullable), artwork_id (nullable), post_content, media_url, created_at, updated_at`

| Function | Endpoint | Who | Notes |
|---|---|---|---|
| Create Feed Post | `POST /api/v1/posts` | Auth | `postContent` 1 to 500 chars; `contentId`/`artworkId` optional, must exist if given |
| Retrieve Social Feed | `GET /api/v1/feed` | Public/Auth | Newest first by default; `?sort=relevance` uses FeedSuggestion score for logged-in users |
| Retrieve single | `GET /api/v1/posts/:id` | Public | |
| Update Post | `PUT /api/v1/posts/:id` | Owner | Only `postContent`, `mediaUrl` editable |
| Delete Post | `DELETE /api/v1/posts/:id` | Owner/Admin | |

**FeedSuggestion**: `suggestion_id, user_id, post_id (nullable), ad_id (nullable), relevance_score, generated_at`
- Simple scoring is enough (for example recency plus whether the author has a tier the user subscribes to). Document your formula.
- Active ads from AdPost may be interleaved into the feed using `frequency`; an ad entry has `adId` set and `postId` null. Feed `limit` and `meta.total` count all entries, including ads.
- Hashtag trending, re-shares and comments are **potentials** (section 2).

### 6.3 M6: Game & Anime Forum Hub

**ForumCategory**: `category_id, category_name, description, created_at`
- `GET /api/v1/forum/categories` (Public). `POST /api/v1/forum/categories` (verified user; creator becomes scoped `forum_owner`). Category update/leave and scoped moderator grant/revoke are documented in the handoff.

**ForumThread**: `thread_id, category_id, creator_id, title, thread_body, created_at, updated_at`

| Function | Endpoint | Who | Notes |
|---|---|---|---|
| Create Forum Thread | `POST /api/v1/forum/threads` | Auth | `categoryId` must exist |
| Retrieve Forum Topics | `GET /api/v1/forum/threads?categoryId=&q=` | Public | Paginated; `q` searches title |
| Retrieve single | `GET /api/v1/forum/threads/:id` | Public | |
| Update Thread | `PUT /api/v1/forum/threads/:id` | Owner | |
| Delete Thread | `DELETE /api/v1/forum/threads/:id` | Owner/Admin | |

### 6.4 M8: Admin System (scope limited to ads and user status)

All endpoints require `requireRole('admin')` unless noted.

**AdPost**: `ad_id, admin_id, ad_title, ad_content, media_url, target_audience, frequency, status, start_date, end_date`

| Function | Endpoint | Notes |
|---|---|---|
| Create Ads Post | `POST /api/v1/admin/ads` | `adminId` from `req.user`; `endDate > startDate`; `status` in `draft`/`active`/`paused`/`ended` |
| Retrieve Ads Posts | `GET /api/v1/admin/ads` | Filter by `status` |
| Update Ads Post / User Status | `PUT /api/v1/admin/ads/:id`, `PATCH /api/v1/admin/users/:id/status` | Status body `{ accountStatus: 'active' \| 'suspended' \| 'banned' }`; an admin cannot change their own status |
| Delete Ads Post | `DELETE /api/v1/admin/ads/:id` | |
| Public ads | `GET /api/v1/ads/active` (Public) | Only `status='active'` and within the date window |

User reports and scoped moderation review are implemented in `backend/src/modules/moderation`; they are documented in the handoff rather than in this legacy scope table.

### 6.5 Extra: Profile Skins
- Skins are MarketplaceItem rows with `item_type='skin'`, created by admins (or creators, if the team decides).
- `GET /api/v1/skins` lists them.
- Buying a skin uses the normal `POST /api/v1/purchases`.
- `PUT /api/v1/users/me/skin` body `{ itemId }`: allowed only if the user has a `paid` Purchase for that skin; sets `profileSkin` to the skin's identifier. `403` if not owned.
- `DELETE /api/v1/users/me/skin` resets to default.
- Only touch the `profile_skin` column; do not edit other User profile logic (M1).

## 7. Payment gateway (mock-first)

### 7.1 Mock charge service (`services/payments.js`)
```js
charge({ amount, currency, country, userId, description })
  -> { ref, status: 'paid'|'failed'|'pending', amountCharged, currency, amountBaseMYR, platformFeeMYR, route }
refund({ ref }) -> { ref, status: 'refunded' }
```
Routes call `backend/src/services/payments.js` directly. There is no `PAYMENT_PROVIDER` switch and no `PaymentProvider` interface in this build.

### 7.2 MockProvider behaviour
- Supported currencies: `MYR`, `USD`, `SGD`, `JPY`, `EUR`. Fixed conversion rates in a config file (state them; they are fake).
- Reject unsupported currencies with `422`.
- Platform commission: **6%** of the base amount, returned as `platformFeeMYR`.
- Regional routing: pick a `route` string by country/currency (for example `local-my`, `apac`, `global`). It is informational but must be returned and testable.
- Deterministic failure trigger for tests: `X-Mock-Payment: fail` or a base amount ending in `.13`. A failed charge creates **no** active subscription and persists a Purchase/Tip with `paymentStatus: 'failed'`.
- `ref` format: `mock_<timestamp>_<random>`, saved to `Purchase.external_gateway_ref`.

### 7.3 Stripe (potential)
`backend/src/services/stripe.js` already has lazy client and webhook/checkout/connect helpers, and the raw webhook is mounted at `POST /api/v1/payments/webhook`. Wiring checkout/connect routes is still a stretch item. Never commit keys.

## 8. Frontend (start only after the module's backend exists on the current branch)

React pages, in this order:
1. **M4 + M5 pages:** creator tier management, tier browse and subscribe, marketplace list and checkout, feed page with post composer.
2. **M6 pages:** forum category list, thread list, thread view, thread create/edit.
3. **M8 pages:** admin ad manager (CRUD table + form), user status control. Hidden from non-admins and also enforced by the API.
4. **Skin picker** and **payment checkout** (currency selector, success/failure states).

Rules:
- One API client module; the base URL comes from env variables. `X-Dev-Bypass: 1` is non-production only.
- Show loading, empty and error states for every list and form.
- Responsive layout (a non-functional requirement). Keep UI strings in one place so M1's localization can wrap them later.
- Login, profile and dev role-login screens are implemented; keep them aligned with the backend auth/profile contract.

## 9. Testing (required)

Minimum **two test runs per function**: one happy path, one failure path.
- Auth: no header gives `401`; wrong role gives `403`; non-owner update/delete gives `403`.
- M4: subscribe twice gives `409`; delete tier with subscribers gives `409`; failed payment creates no active subscription; `/access` is true/false correctly.
- M5: post with nonexistent `artworkId` gives `400/404`; feed pagination bounds include ads.
- M6: thread in nonexistent category gives `400/404`; owner vs admin delete.
- M8: ad date validation; admin cannot change own status; public ads endpoint only shows active ads in window.
- Skins: apply unowned skin gives `403`.
- Use a clean seeded database before each run; DB suites require `ACG_TEST_DB=dev`.

## 10. Definition of done (per module)

- [ ] All listed endpoints implemented with validation and role checks
- [ ] Tests written and passing (section 9)
- [ ] No edits to out-of-scope modules; only additive edits to shared files
- [ ] Works with JWT bearer auth (`/api/v1`) and does not depend on mock headers
- [ ] Any schema change reflected in `schema.sql` **and** reported (UML/ERD/data dictionary must be updated by the team)
- [ ] Branch is up to date with the current branch (`Cl3-branch`); work continues here, not on `main`

## 11. Handoff report (post this when you finish)

```
Module/branch:
Endpoints delivered:
Tests: passed/total, how to run:
Assumptions made (e.g. tip modelling, MYR storage):
Schema changes (if any):
Potentials attempted (if any):
Known gaps / blockers:
```

## 12. When unsure

Do not invent new tables, columns, roles or modules. If the spec is ambiguous or the schema blocks you, choose the smallest reasonable option, document it in the handoff report, and keep going. The items most likely to need a human decision are tip modelling, currency storage, the feed scoring formula, and who may create skins.
