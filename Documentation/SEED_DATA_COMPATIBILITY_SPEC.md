# ACG Platform: Seed Data Compatibility Specification

Version 1.0 | 20 Nov 2026 | Current branch `Cl3-branch` | Audience: implementation agent

## 1. Purpose

Prepare `backend/src/seed.sql` and the minimum supporting app code so the shipped demo dataset works with the completed M4/M5/M6/M8 modules and the frontend handoff. The current seed is structurally loadable but contains legacy marketplace types, unusable login hashes, stale ads, no tips, and currency values that do not match the UI/API defaults.

This specification is the source of truth for the implementation work. Do not broaden backend enums to fit legacy seed strings.

## 2. Baseline findings

Static analysis of `backend/src/seed.sql` (145,499 lines) found:

| Area | Current state | Compatibility result |
| --- | --- | --- |
| Base load | 2,000 users, 4,000 contents, 26,106 chapters, 8,000 artwork posts, 15,000 feed posts, 8 forum categories, 6,000 threads | Row counts and implicit FK IDs are consistent on a fresh import |
| User roles/statuses | `admin:1`, `moderator:20`, `creator:496`, `user:1483`; statuses `active/pending/suspended/banned` | Matches `users.role` and `users.account_status` enums |
| Marketplace types | 3,000 items: `brush_pack 621`, `commission_slot 599`, `ebook 601`, `wallpaper 625`, `sticker_set 554` | Breaks `itemType` enum in `backend/src/modules/items/items.schema.js:7`; no `skin` items |
| Tiers | 1,022 rows; insert omits `currency` and `stripe_price_id` | DB defaults apply `USD`; API/UI default is `MYR` |
| Purchases | 12,000 rows; insert omits `currency` and `platform_fee` | DB defaults apply `USD`/`0`; UI default is `MYR` |
| Tips | 0 rows | M4 tip demo/history has no data |
| Ads | 50 rows; 11 inverted `start_date`/`end_date`; 0 active on 2026-11-19 | Active ads/feed demo will not render |
| Passwords | Placeholder bcrypt-like hashes | Normal login is impossible |
| `profile_skin` | Named values: `sakura`, `midnight`, `ocean`, `default` | Skins module stores numeric item IDs as strings |
| Checkout UI | `frontend/src/features/marketplace/CheckoutPage.js:28-31` searches only first 100 items | Direct `/checkout/:id` fails for most seeded items |

## 3. Decisions

1. Backend and frontend enums are canonical. Normalize seed data; do not change `itemType` validation.
2. Preserve row order and implicit auto-increment IDs for existing rows. Retype rows in place; append new rows only at the end of their table block.
3. Demo currency is `MYR` across tiers, purchases, and tips.
4. Seeded passwords may use one shared demo password because this is non-production seed data. Never use this hash in production.
5. Skin assignment through the API uses numeric `marketplace_items.item_id` values. Legacy named skins are removed from seeded users.
6. Ads must be time-stable: active demo ads should remain active for a wide date range rather than being tied to the assignment week.
7. Add a public item detail endpoint instead of making checkout scan paginated list results.

## 4. Required changes

### 4.1 `backend/src/seed.sql`

#### 4.1.1 Marketplace item types

Retype existing `marketplace_items.item_type` values in place:

| Current value | New value |
| --- | --- |
| `brush_pack` | `other` |
| `commission_slot` | `commission` |
| `ebook` | `other` |
| `wallpaper` | `other` |
| `sticker_set` | `other` |

Do not change row count or row order in this step.

After this change, the first 3,000 items should have only `commission` and `other`.

#### 4.1.2 Append skin items

Append exactly 20 new rows to the existing `marketplace_items` INSERT block. These become IDs `3001` through `3020`.

Requirements for each appended row:

- `creator_id` must be an active user with role `creator` already present in the seed, for example `23`, `26`, `28`, `44`, `58`, `59`, `60`, `65`, `71`, `86`.
- `item_name`, `description`, `price`, `item_type`, `media_url`, `created_at`, `updated_at` must use the same column order as the existing insert.
- `item_type` must be exactly `skin`.
- Use stable `https://picsum.photos/seed/skinNN/600/600` media URLs.
- Use prices from the existing price set: `1.50`, `3.00`, `5.00`, `9.90`, `15.00`, `25.00`, `49.00`.

Expected final item type domain:

| item_type | Count |
| --- | ---: |
| `commission` | 599 |
| `other` | 2401 |
| `skin` | 20 |

#### 4.1.3 Append skin purchases

Append 10 rows to the existing `purchases` INSERT block so at least one active non-creator user owns each appended skin.

Use this explicit column list and order:

```sql
INSERT INTO purchases (user_id,item_id,amount,currency,platform_fee,payment_status,external_gateway_ref,purchased_at) VALUES
```

Existing purchase rows must also be rewritten to use that column list, with:

- `currency = 'MYR'`
- `platform_fee = 0.00`

Appended rows must:

- Reference `item_id` values `3001` through `3010`.
- Use active `user_id` values that are not the item creator.
- Use `payment_status = 'paid'`.
- Use unique `external_gateway_ref` values that do not collide with existing `pi_test_NNNNNNNN` values, for example `pi_skin_seed_0001` through `pi_skin_seed_0010`.
- Use valid `purchased_at` datetimes.

Expected total purchase count: `12,010`.

#### 4.1.4 Tier currency

Rewrite all `subscription_tiers` INSERT blocks to use:

```sql
INSERT INTO subscription_tiers (creator_id,tier_name,price,benefits,billing_cycle,currency,stripe_price_id,created_at,updated_at) VALUES
```

For every row:

- `currency = 'MYR'`
- `stripe_price_id = NULL`

Expected tier count remains `1,022`.

#### 4.1.5 Tips seed data

Append a `tips` INSERT block after the purchases block. Use this exact column list:

```sql
INSERT INTO tips (from_user_id,to_creator_id,amount,currency,platform_fee,message,payment_status,external_gateway_ref,created_at) VALUES
```

Requirements:

- Insert exactly 20 rows.
- `from_user_id` must be an active user.
- `to_creator_id` must be an active user with role `creator` or `admin`.
- No row may have `from_user_id = to_creator_id`.
- `currency = 'MYR'`.
- `platform_fee = 0.00`.
- Include at least one row for each `payment_status`: `paid`, `pending`, `failed`, `reserved`, `refunded`.
- Use unique `external_gateway_ref` values, for example `pi_tip_seed_0001` through `pi_tip_seed_0020`.
- `message` may be short plain text or `NULL`.
- `created_at` must be a valid datetime.

#### 4.1.6 Ads

Update `ad_posts` rows so:

- Every row with both dates present has `end_date > start_date`.
- At least 5 rows have `status = 'active'`, `start_date <= 2026-11-19`, and `end_date >= 2026-11-19`.
- To avoid future staleness, set active demo ads to `start_date = '2020-01-01 00:00:00'` and `end_date = '2099-12-31 23:59:59'`.
- Leave status distribution otherwise intact where possible.
- Keep the row count at `50`.

#### 4.1.7 Login hashes

Replace every `users.password_hash` placeholder value with one valid bcrypt hash for the demo password:

```text
ACGdemo123!
```

Use bcrypt cost 10. Apply the same hash to all seeded users.

Document the demo credential in the spec output/summary, not in application code.

#### 4.1.8 Profile skins

Set every `users.profile_skin` value to `NULL`.

Do not seed named skin strings. The skins demo should apply a numeric skin item ID through `PUT /api/v1/users/me/skin`.

### 4.2 Backend item detail endpoint

Add a public detail endpoint to the items module.

File: `backend/src/modules/items/items.routes.js`

- Add `router.get('/:id', validate(schema.idParam), ...)` before mutation routes.
- Return `res.json({ data: await service.find(id) })` or equivalent.
- Register in OpenAPI: `reg('get', '/items/:id', 'Get marketplace item by id', schema.idParam)`.

File: `backend/src/modules/items/items.service.js`

- Add a `find(id)` function using `MarketplaceItem.findByPk(id)`.
- Throw the existing not-found error for unknown IDs.
- Do not expose any user/email fields beyond what the existing item serializer returns.

No schema/migration changes are required.

### 4.3 Frontend checkout lookup

File: `frontend/src/api/modules.js`

- Add `get: (id) => unwrap(api.get(\`/items/${id}\`))` to the `items` wrapper.

File: `frontend/src/features/marketplace/CheckoutPage.js`

- Replace the `items.list({ limit: 100 }) + find(...)` logic in `fetchItem` with `items.get(id)`.
- Keep existing loading, error, retry, and not-found UI behavior.
- Preserve localized strings.

## 5. Out of scope

- Do not add seed rows for `commissions`, `comments`, `forum_replies`, `likes`, `follows`, `shares`, `chapter_pages`, `tags`, `taggings`, `notifications`, `audit_logs`, or `password_resets`.
- Do not change M4/M5/M6/M8 business rules.
- Do not change the API response envelope.
- Do not add comments to source files.
- Do not commit changes.

## 6. Acceptance criteria

### 6.1 Static seed validation

After edits, these must be true when `backend/src/seed.sql` is parsed on a fresh database:

- `users` count is `2,000`; all `password_hash` values are the same valid bcrypt hash; all `profile_skin` values are `NULL`.
- `subscription_tiers` count is `1,022`; all rows have `currency = 'MYR'` and `stripe_price_id = NULL`.
- `user_subscriptions` count remains `15,000`.
- `marketplace_items` count is `3,020`; item type counts are exactly `commission:599`, `other:2401`, `skin:20`.
- `purchases` count is `12,010`; all rows have `currency = 'MYR'` and `platform_fee = 0.00`.
- `tips` count is `20`; no self-tips; all five payment statuses are represented.
- `ad_posts` count is `50`; zero inverted date ranges; at least five active ads in the current date window.
- All existing implicit FK references remain valid.
- No unique key duplicates are introduced.

### 6.2 Runtime validation

On a scratch dev database with schema, migration, and the updated seed loaded:

- `POST /api/v1/auth/login` with identifier `admin` (or `admin@example.com`) and password `ACGdemo123!` returns HTTP 200 and a token.
- `GET /api/v1/items/3001` returns HTTP 200 with `data.itemType === 'skin'`.
- `GET /api/v1/skins` returns at least 20 items.
- A paid seeded purchase allows the owning user to apply skin item `3001`.
- `GET /api/v1/feed` includes at least one active ad.
- Direct frontend route `/checkout/3001` resolves the item by ID, not by first-100 list scan.
- Deliverables smoke suite remains `7 passed, 0 failed`.

### 6.3 Quality gates

Run and record:

```bash
cd backend && npm test -- --runInBand
docker compose -f docker-compose.dev.yml exec -T backend npm run migrate
docker compose -f docker-compose.dev.yml exec -T backend npm run test:integration
cd backend && npm run lint
cd frontend && CI=true npm test -- --watchAll=false
cd frontend && npm run build
git diff --check
```

Expected:

- Backend unit: at least 30 passed; no new failures.
- Backend integration: at least 60 passed.
- Backend lint: 0 errors; existing 1 warning acceptable.
- Frontend tests: 60 passed.
- Frontend build: compiled successfully.
- `git diff --check`: clean.

## 7. Handoff requirements

The implementation agent must report:

1. Files changed.
2. Seed count table after edits.
3. Demo credential.
4. Smoke suite result.
5. Test/lint/build results.
6. Any deviation from this specification with rationale.

Do not update `Documentation/PRODUCT_AGENT_HANDOFF.md` unless the implementation agent is explicitly asked to do so.
