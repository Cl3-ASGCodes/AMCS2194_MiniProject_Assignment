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
- **Schema:** 15 tables (User, Content, Chapter, ArtworkPost, SubscriptionTier, UserSubscription, MarketplaceItem, Purchase, FeedPost, FeedSuggestion, PersonalMessaging, ForumCategory, ForumThread, Report, AdPost) defined in `schema.sql`. Do not rename tables or columns.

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

M1 User Profile/Localization, M2 Comic & Novel Reader, M3 Artwork Portfolio, M7 Reporting, customisable landing page, personal messaging, LLM integration, live streaming, physical merchandise, 3D engines.
These belong to other people. Where you depend on them, use the **mock layer** (section 4).

### Potentials (stretch only; do NOT start until all core items pass tests)

1. Comments and re-shares on FeedPost (needs new `Comment` and `Share` tables; update UML + ERD in the same change).
2. A dedicated `Skin` table instead of using MarketplaceItem.
3. Real Stripe test-mode provider behind the existing `PaymentProvider` interface.

If you do a potential, say so explicitly in your handoff report.

## 3. Git rules (strict)

- **All work happens on `dev`-derived branches. Never commit to or merge into `main`.**
- Branches:
  - `feature/mock-deps` (from `dev`): mock auth and stubs. Merged into `dev` first.
  - `feature/m4-subscription`, `feature/m5-feed`, `feature/m6-forum`, `feature/m8-admin`, `feature/payments`, `feature/skins` (each from `dev`, merged back into `dev`).
- Rebase or merge `dev` into your branch before opening a merge request.
- Small commits, message format: `m4: add tier CRUD endpoints`.
- One agent owns one module. Do not edit another module's files. The only shared files you may touch are the router index and `schema.sql` (see 6.2); keep those edits minimal and additive.

## 4. Mock layer (`feature/mock-deps`)

Purpose: let M4/M5/M6/M8 be built and tested before M1/M2/M3 exist.

### 4.1 Mock auth middleware
- Enabled with `MOCK_AUTH=true` (default in dev/test, off in production).
- Reads headers `X-Mock-User-Id` and `X-Mock-Role` (`user` | `creator` | `admin`) and sets `req.user = { user_id, role }`.
- Exposes the same shape the real JWT middleware will, so swapping later requires **no route changes**.
- Provides `requireAuth` and `requireRole(...roles)` helpers. All modules must use these, never read headers directly.

### 4.2 Seed data (`seed.sql` or seed script)
- At least: 2 `user`, 2 `creator`, 1 `admin` rows in User, with `account_status='active'`.
- A few Content and ArtworkPost rows so FeedPost foreign keys resolve.

### 4.3 Stub lookups
- `GET /mock/users/:id`, `GET /mock/content/:id`, `GET /mock/artwork/:id`, reading straight from the tables. Only for dev use; remove or disable when the real modules land.

## 5. Global conventions

### 5.1 Response format
```json
{ "success": true,  "data": { } }
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "price must be >= 0" } }
```

### 5.2 Status codes
`200` ok, `201` created, `400` validation, `401` not authenticated, `403` wrong role / not owner, `404` not found, `409` conflict (e.g. deleting a tier with active subscribers), `422` business rule failure, `500` unexpected.

### 5.3 Rules for every endpoint
- Validate all input server-side (types, lengths, required fields). Reject unknown enum values.
- Parameterised queries only. No string-concatenated SQL.
- Ownership checks: update/delete allowed for the owner **or** an admin.
- Never return `password_hash`.
- Suspended or banned users (`account_status != 'active'`) cannot create content, subscribe, or purchase.
- Paginate list endpoints: `?page=1&limit=20` (max limit 100), return `{ items, page, limit, total }`.
- Set `created_at` / `updated_at` in the data layer; do not trust client values.

### 5.4 Suggested layout (follow the repo's existing structure if different)
```
src/
  routes/        index.js, tiers.js, subscriptions.js, items.js, purchases.js, posts.js, feed.js, forum.js, admin.js, skins.js
  controllers/
  services/      payment/ (PaymentProvider.js, MockProvider.js, index.js)
  middleware/    auth.js, validate.js, errorHandler.js
  db/            pool.js
tests/
```
Each module registers its router in `routes/index.js` with one line.

## 6. Module specifications

Role legend: **Auth** = any logged-in user, **Creator** = role `creator`, **Admin** = role `admin`, **Public** = no login.

### 6.1 M4: Creator Subscription & Marketplace

**SubscriptionTier**: `tier_id, creator_id, tier_name, price, benefits, billing_cycle, created_at, updated_at`

| Function | Endpoint | Who | Notes |
|---|---|---|---|
| Create Tier | `POST /api/tiers` | Creator | `creator_id` from `req.user`; `price >= 0`; `billing_cycle` in `monthly`/`yearly` |
| Retrieve Tier Access | `GET /api/tiers/:id/access` | Auth | Returns `{ hasAccess }` true if the user has an `active` UserSubscription for that tier (or owns it) |
| List tiers | `GET /api/tiers?creator_id=` | Public | |
| Update Tier Pricing | `PUT /api/tiers/:id` | Owner/Admin | Price change applies to future billing only |
| Delete Tier | `DELETE /api/tiers/:id` | Owner/Admin | `409` if active subscribers exist |

**UserSubscription**: `subscription_id, user_id, tier_id, status, start_date, end_date`
- `POST /api/subscriptions` (Auth) body `{ tier_id }`: charge via PaymentProvider (section 7); on success create row with `status='active'`, `start_date=now`, `end_date` by billing cycle. A user cannot hold two active subscriptions to the same tier (`409`).
- `GET /api/subscriptions/me`, `PATCH /api/subscriptions/:id/cancel` (owner): sets `status='cancelled'`, access stays until `end_date`.

**MarketplaceItem**: `item_id, creator_id, item_name, description, price, item_type, media_url, created_at, updated_at`
- `item_type` values: `commission`, `skin`, `tip`, `other`.
- `POST/GET/PUT/DELETE /api/items` (Creator creates; owner/admin updates/deletes; Public reads). Admin may create `skin` items.

**Purchase**: `purchase_id, user_id, item_id, amount, payment_status, external_gateway_ref, purchased_at`
- `POST /api/purchases` (Auth) body `{ item_id, currency?, country? }`: charge via PaymentProvider, store `payment_status` (`paid` | `failed` | `pending`) and `external_gateway_ref`.
- `GET /api/purchases/me`.
- Tipping: `POST /api/tips` body `{ creator_id, amount, currency }`. The schema has no tips table and `Purchase.item_id` is required, so each creator gets one auto-created MarketplaceItem with `item_type='tip'`; the tip amount is stored in `Purchase.amount`. **Flag this assumption in your handoff report.**
- Store `Purchase.amount` in MYR (base currency). The schema has no currency column; if you add one, update the UML and ERD in the same change.

### 6.2 M5: Social Microblogging & Feed

**FeedPost**: `post_id, author_id, content_id (nullable), artwork_id (nullable), post_content, media_url, created_at, updated_at`

| Function | Endpoint | Who | Notes |
|---|---|---|---|
| Create Feed Post | `POST /api/posts` | Auth | `post_content` 1 to 500 chars (state your limit); `content_id`/`artwork_id` optional, must exist if given |
| Retrieve Social Feed | `GET /api/feed` | Public/Auth | Newest first by default; `?sort=relevance` uses FeedSuggestion score for logged-in users |
| Retrieve single | `GET /api/posts/:id` | Public | |
| Update Post | `PUT /api/posts/:id` | Owner | Only `post_content`, `media_url` editable |
| Delete Post | `DELETE /api/posts/:id` | Owner/Admin | |

**FeedSuggestion**: `suggestion_id, user_id, post_id (nullable), ad_id (nullable), relevance_score, generated_at`
- Simple scoring is enough (for example recency plus whether the author has a tier the user subscribes to). Document your formula.
- Active ads from AdPost may be interleaved into the feed using `frequency`; an ad entry has `ad_id` set and `post_id` null.
- Hashtag trending, re-shares and comments are **potentials** (section 2).

### 6.3 M6: Game & Anime Forum Hub

**ForumCategory**: `category_id, category_name, description, created_at`
- `GET /api/forum/categories` (Public). `POST /api/forum/categories` (Admin only).

**ForumThread**: `thread_id, category_id, creator_id, title, thread_body, created_at, updated_at`

| Function | Endpoint | Who | Notes |
|---|---|---|---|
| Create Forum Thread | `POST /api/forum/threads` | Auth | `category_id` must exist |
| Retrieve Forum Topics | `GET /api/forum/threads?category_id=&q=` | Public | Paginated; `q` searches title |
| Retrieve single | `GET /api/forum/threads/:id` | Public | |
| Update Thread | `PUT /api/forum/threads/:id` | Owner | |
| Delete Thread | `DELETE /api/forum/threads/:id` | Owner/Admin | |

### 6.4 M8: Admin System (scope limited to ads and user status)

All endpoints require `requireRole('admin')` unless noted.

**AdPost**: `ad_id, admin_id, ad_title, ad_content, media_url, target_audience, frequency, status, start_date, end_date`

| Function | Endpoint | Notes |
|---|---|---|
| Create Ads Post | `POST /api/admin/ads` | `admin_id` from `req.user`; `end_date > start_date`; `status` in `draft`/`active`/`paused`/`expired` |
| Retrieve Ads Posts | `GET /api/admin/ads` | Filter by `status` |
| Update Ads Post / User Status | `PUT /api/admin/ads/:id`, `PATCH /api/admin/users/:id/status` | Status body `{ account_status: 'active' \| 'suspended' \| 'banned' }`; an admin cannot change their own status |
| Delete Ads Post | `DELETE /api/admin/ads/:id` | |
| Public ads | `GET /api/ads/active` (Public) | Only `status='active'` and within the date window |

Viewing and reviewing reports (M7) is **not** part of this assignment.

### 6.5 Extra: Profile Skins
- Skins are MarketplaceItem rows with `item_type='skin'`, created by admins (or creators, if the team decides).
- `GET /api/skins` lists them.
- Buying a skin uses the normal `POST /api/purchases`.
- `PUT /api/users/me/skin` body `{ item_id }`: allowed only if the user has a `paid` Purchase for that skin; sets `User.profile_skin` to the skin's identifier (use `item_id` as a string unless the team defines another format). `403` if not owned.
- `DELETE /api/users/me/skin` resets to default.
- Only touch the `profile_skin` column; do not edit other User profile logic (M1).

## 7. Payment gateway (mock-first)

### 7.1 Interface (`services/payment/PaymentProvider.js`)
```js
createCharge({ amount, currency, country, userId, description })
  -> { ref, status: 'paid'|'failed'|'pending', amountCharged, currency, amountBaseMYR, platformFeeMYR, route }
refund({ ref }) -> { ref, status: 'refunded' }
```
Controllers must call the provider only through `services/payment/index.js`, which selects the provider from `PAYMENT_PROVIDER=mock|stripe` (default `mock`).

### 7.2 MockProvider behaviour
- Supported currencies: `MYR`, `USD`, `SGD`, `JPY`, `EUR`. Fixed conversion rates in a config file (state them; they are fake).
- Reject unsupported currencies with `422`.
- Platform commission: **6%** of the base amount, returned as `platformFeeMYR`.
- Regional routing: pick a `route` string by country/currency (for example `local-my`, `apac`, `global`). It is informational but must be returned and testable.
- Deterministic failure trigger for tests: a request carrying `X-Mock-Payment: fail` (or amount ending in `.13`; pick one and document it) returns `status: 'failed'`. A failed charge creates **no** active subscription and a Purchase with `payment_status='failed'`.
- `ref` format: `mock_<timestamp>_<random>`, saved to `Purchase.external_gateway_ref`.

### 7.3 Stripe (potential)
Implement the same interface with Stripe test keys from env vars. Never commit keys. Only do this after core items pass.

## 8. Frontend (start only after the module's backend is merged to `dev`)

React pages, in this order:
1. **M4 + M5 pages:** creator tier management, tier browse and subscribe, marketplace list and checkout, feed page with post composer.
2. **M6 pages:** forum category list, thread list, thread view, thread create/edit.
3. **M8 pages:** admin ad manager (CRUD table + form), user status control. Hidden from non-admins and also enforced by the API.
4. **Skin picker** and **payment checkout** (currency selector, success/failure states).

Rules:
- One API client module; the base URL and mock headers come from env variables.
- Show loading, empty and error states for every list and form.
- Responsive layout (a non-functional requirement). Keep UI strings in one place so M1's localization can wrap them later.
- Do not implement login or profile screens (M1).

## 9. Testing (required)

Minimum **two test runs per function**: one happy path, one failure path.
- Auth: no header gives `401`; wrong role gives `403`; non-owner update/delete gives `403`.
- M4: subscribe twice gives `409`; delete tier with subscribers gives `409`; failed payment creates no active subscription; `/access` is true/false correctly.
- M5: post with nonexistent `artwork_id` gives `400/404`; feed pagination bounds.
- M6: thread in nonexistent category gives `400/404`; owner vs admin delete.
- M8: ad date validation; admin cannot change own status; public ads endpoint only shows active ads in window.
- Skins: apply unowned skin gives `403`.
- Use a separate test database; seed before each run.

## 10. Definition of done (per module)

- [ ] All listed endpoints implemented with validation and role checks
- [ ] Tests written and passing (section 9)
- [ ] No edits to out-of-scope modules; only additive edits to shared files
- [ ] Works with `MOCK_AUTH=true` and does not depend on real M1/M2/M3
- [ ] Any schema change reflected in `schema.sql` **and** reported (UML/ERD/data dictionary must be updated by the team)
- [ ] Branch is up to date with `dev`; merge request targets `dev`, never `main`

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
