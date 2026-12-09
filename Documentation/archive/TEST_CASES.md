# ACG Content Platform: Test Case Plan

Scope: M4 Subscription & Marketplace, M5 Feed, M6 Forum, M8 Admin (ads + user status + role grants), Moderation/reports including confirmed-violation enforcement and legal packets, Notifications including violation notices, Profile Skins, Payment Gateway (mock), JWT auth layer, and the frontend pages for these.
Canonical API contract: `Documentation/PRODUCT_AGENT_HANDOFF.md` sections 3 and 9. `AGENT_GUIDELINE.md` is retained as legacy planning context only.

> **Honest limit:** no test plan can prove a system is bug-free. This plan aims for full coverage of the specified behaviour, boundary values, permissions, state transitions, failure paths and common security faults. Passing everything means "no known defects against this spec", which is the realistic exit bar.

---

## 0. Conventions

### 0.1 Test fixtures (seed before every run)

| Key | Role | accountStatus | Notes |
|---|---|---|---|
| U1, U2 | user | active | Ordinary fans |
| C1, C2 | creator | active | C1 has tiers/items, C2 is empty |
| A1, A2 | admin | active | |
| S1 | user | suspended | |
| B1 | user | banned | |
| M1 | user | active | Global `moderator` grant |
| PM1 | user | active | `post_moderator` grant, age/approval floors met |
| FO1, FM1 | user | active | Scoped `forum_owner` / `forum_moderator` grants on Forum #1 |
| Content #1, Artwork #1 | stub | n/a | Exist for FK tests; #9999 never exists |

### 0.2 Columns
- **ID**: `<area>-<nn>`. **Pri**: P1 = must pass before merge, P2 = should pass, P3 = nice to have.
- **Type**: F functional, N negative, B boundary, S security, C concurrency, I integration, U UI, P performance.
- "Expected" always includes the HTTP status; error bodies follow `{ error: { code, message, requestId, details? } }` and success bodies follow `{ data, meta? }`. All endpoints use the `/api/v1` prefix, JWT bearer auth where protected, and camelCase request/response fields.

### 0.3 Rules for the test suite
1. Each test starts from a clean seeded database (or a rolled-back transaction).
2. Each CRUD function needs at least one happy and one failure test (budget requirement); this plan exceeds that.
3. Tests must not depend on execution order.
4. Record results in the matrix in section 18.

---

## 1. Cross-cutting: authentication and roles (`AUTH`)

| ID | Pri | Type | Scenario | Setup / Input | Expected |
|---|---|---|---|---|---|
| AUTH-01 | P1 | N | Protected endpoint, no token | `POST /api/v1/posts` without `Authorization` | 401 |
| AUTH-02 | P1 | N | Malformed bearer token | `Authorization: Bearer not-a-jwt` | 401 |
| AUTH-03 | P1 | N | Non-bearer auth scheme | `Authorization: Basic abc` | 401 (not 500) |
| AUTH-04 | P1 | N | Invalid role claim | Signed token with `role: superadmin` | 401 or 403, never elevated access |
| AUTH-05 | P1 | S | Role claim mismatches DB role | U1 token with `role: admin` | Effective role is DB role (user); admin endpoints 403 |
| AUTH-06 | P1 | N | User calls creator-only endpoint | U1 `POST /api/v1/tiers` | 403 |
| AUTH-07 | P1 | N | User/creator calls admin endpoint | C1 `GET /api/v1/admin/ads` | 403 |
| AUTH-08 | P1 | N | Suspended user writes | S1 `POST /api/v1/posts` | 403 |
| AUTH-09 | P1 | N | Banned user writes | B1 `POST /api/v1/forum/threads` | 403 |
| AUTH-10 | P2 | F | Suspended user can still read public data | S1 `GET /api/v1/feed` | 200 |
| AUTH-11 | P1 | F | Status change takes effect immediately | A1 suspends U1; U1 retries a write | 403 on next request |
| AUTH-12 | P2 | F | Dev bypass ignored outside development | `X-Dev-Bypass: 1` in a production build | Header ignored, 401 where auth is required |
| AUTH-13 | P2 | F | Public endpoints work without auth | `GET /api/v1/tiers`, `/api/v1/feed`, `/api/v1/forum/threads`, `/api/v1/ads/active` | 200 |
| AUTH-14 | P2 | N | Duplicate/conflicting auth headers | Two `Authorization` values | Deterministic result, no crash |
| AUTH-15 | P3 | N | Very long token value | 10 KB bearer token | 400/401, no crash |

Dev note: mint test tokens with `POST /api/v1/dev/token`; `X-Dev-Bypass: 1` is development-only.

## 2. Cross-cutting: validation, pagination and errors (`VAL`)

| ID | Pri | Type | Scenario | Input | Expected |
|---|---|---|---|---|---|
| VAL-01 | P1 | N | Malformed JSON body | `{"title":` | 400, JSON error body (not HTML stack trace) |
| VAL-02 | P1 | N | Empty body on POST | `{}` | 400 listing missing fields |
| VAL-03 | P1 | N | Wrong content type | `text/plain` body | 400/415 |
| VAL-04 | P1 | N | Wrong field types | `price:"abc"`, `tierId:"x"` | 400 |
| VAL-05 | P1 | B | Required string empty / whitespace only | `tierName:"   "` | 400 |
| VAL-06 | P1 | B | String exactly at max length | `VARCHAR(n)` max | 201 |
| VAL-07 | P1 | B | String at max+1 | max+1 chars | 400 (not DB truncation or 500) |
| VAL-08 | P2 | N | Unknown extra fields | `role:"admin"` in a post body | Ignored; no mass-assignment |
| VAL-09 | P2 | N | Null for required field | `title:null` | 400 |
| VAL-10 | P1 | N | Path id non-numeric | `GET /api/v1/posts/abc` | 400/404, not 500 |
| VAL-11 | P1 | B | Path id 0, -1, huge | `/api/v1/posts/0`, `-1`, `99999999999999999999` | 400/404 |
| VAL-12 | P1 | N | Nonexistent resource | `GET /api/v1/posts/9999` | 404 |
| VAL-13 | P1 | B | Pagination defaults | no params | page 1, limit 20, correct `total` |
| VAL-14 | P1 | B | `limit=100` allowed, `limit=101` | | 200 with 100; 101 clamped to 100 or 400 (document which) |
| VAL-15 | P1 | B | `page=0`, `page=-1`, `limit=0`, `limit=abc` | | 400 or safe default, never negative OFFSET |
| VAL-16 | P2 | B | Page beyond last | `page=9999` | 200, empty `data`, correct `meta.total` |
| VAL-17 | P2 | F | Unicode content | Japanese, emoji, RTL text in title/body | Stored and returned intact (check DB charset utf8mb4) |
| VAL-18 | P2 | F | Leading/trailing whitespace | `" Title "` | Trimmed (or consistently preserved) |
| VAL-19 | P1 | S | Unhandled error | Force a DB failure | 500 generic message, no stack trace or SQL in the response |
| VAL-20 | P2 | F | Unknown route | `GET /api/v1/nope` | 404 JSON |

## 3. M4: Subscription tiers (`TIER`)

| ID | Pri | Type | Scenario | Input | Expected |
|---|---|---|---|---|---|
| TIER-01 | P1 | F | Create tier | C1: name, price 5.00, benefits, monthly | 201; `creatorId`=C1; timestamps set |
| TIER-02 | P1 | N | Client tries to set `creatorId` | body `creatorId: C2` | Ignored; owner is C1 |
| TIER-03 | P1 | B | Price 0 | `price:0` | 201 (free tier) or 400; follow spec, document |
| TIER-04 | P1 | N | Negative price | `-1` | 400 |
| TIER-05 | P1 | B | Price precision | `5.999`, `5.00`, `0.01` | Rounded/rejected consistently; DECIMAL(10,2) honoured |
| TIER-06 | P1 | B | Price max | `99999999.99` ok, `100000000` | 201 / 400 (no overflow 500) |
| TIER-07 | P1 | N | Invalid billing cycle | `"weekly"` | 400 |
| TIER-08 | P2 | N | Missing benefits | omitted | 201 (if optional) or 400 per spec |
| TIER-09 | P2 | N | Duplicate tier name for same creator | same `tierName` twice | 409 or allowed; document |
| TIER-10 | P1 | F | List tiers by creator | `?creatorId=C1` | 200, only C1's tiers |
| TIER-11 | P2 | F | List tiers, creator with none | `?creatorId=C2` | 200, empty list |
| TIER-12 | P2 | N | List tiers, nonexistent creator | `?creatorId=9999` | 200 empty or 404; document |
| TIER-13 | P1 | F | Update tier price | C1 `PUT` price 8.00 | 200; `updatedAt` changed |
| TIER-14 | P1 | N | Non-owner update | C2 `PUT` C1's tier | 403 |
| TIER-15 | P1 | F | Admin updates any tier | A1 `PUT` | 200 |
| TIER-16 | P1 | F | Price change does not alter existing subscriptions | U1 subscribed at 5.00, price now 8.00 | Existing subscription record unchanged |
| TIER-17 | P2 | N | Update nonexistent tier | `PUT /api/v1/tiers/9999` | 404 |
| TIER-18 | P2 | N | Partial update with empty body | `{}` | 400 |
| TIER-19 | P1 | F | Delete tier with no subscribers | C1 `DELETE` | 200/204; gone from list |
| TIER-20 | P1 | N | Delete tier with active subscribers | | 409 |
| TIER-21 | P2 | F | Delete tier with only cancelled/expired subscriptions | | Allowed or 409; document; no orphan FK error (no 500) |
| TIER-22 | P1 | N | Non-owner delete | C2 | 403 |
| TIER-23 | P2 | N | Delete twice | second `DELETE` | 404 |
| TIER-24 | P1 | S | SQL injection in `creatorId` filter | `?creatorId=1 OR 1=1` | 400, no data leak |
| TIER-25 | P2 | S | HTML/script in `tierName`, `benefits` | `<script>alert(1)</script>` | Stored as text; escaped on render (see UI-xx) |

### 3.1 Tier access (`ACC`)

| ID | Pri | Type | Scenario | Setup | Expected |
|---|---|---|---|---|---|
| ACC-01 | P1 | F | Active subscriber has access | U1 active on tier | `hasAccess:true` |
| ACC-02 | P1 | F | Non-subscriber | U2 | `false` |
| ACC-03 | P1 | F | Creator has access to own tier | C1 | `true` |
| ACC-04 | P1 | B | Subscription expired (`endDate` in past) | status still `active` | `false` (date check, not just status) |
| ACC-05 | P1 | B | Cancelled but before `endDate` | | `true` until `endDate`, then `false` |
| ACC-06 | P1 | B | Exactly at `endDate` | now == endDate | Deterministic (document inclusive/exclusive) |
| ACC-07 | P1 | N | Unauthenticated | | 401 |
| ACC-08 | P2 | N | Nonexistent tier | | 404 |
| ACC-09 | P2 | F | Subscribed to a different tier of same creator | | `false` for this tier |
| ACC-10 | P1 | N | Suspended subscriber | S1 with active sub | Follow policy; document (access denied or kept) |

## 4. M4: Subscriptions (`SUB`)

| ID | Pri | Type | Scenario | Input | Expected |
|---|---|---|---|---|---|
| SUB-01 | P1 | F | Subscribe | U1 `POST {tierId}` | 201; status `active`; `endDate` = start + cycle |
| SUB-02 | P1 | B | Monthly end date at month end | Subscribe on Jan 31 | `endDate` valid (Feb 28/29 or Mar 3 per rule), never invalid date |
| SUB-03 | P2 | B | Yearly on Feb 29 | | Valid `endDate` |
| SUB-04 | P1 | N | Already actively subscribed to same tier | second `POST` | 409; only one active row |
| SUB-05 | P1 | C | Double-click / two simultaneous subscribe requests | parallel x2 | Exactly one subscription and one charge |
| SUB-06 | P1 | N | Nonexistent tier | `tierId:9999` | 404 |
| SUB-07 | P1 | N | Missing `tierId` | | 400 |
| SUB-08 | P1 | N | Subscribe to own tier | C1 on C1's tier | 422/403 or allowed; document |
| SUB-09 | P1 | N | Payment fails | `X-Mock-Payment: fail` | 422; no active subscription created |
| SUB-10 | P1 | N | Suspended/banned subscribes | S1, B1 | 403 |
| SUB-11 | P1 | F | Resubscribe after cancellation/expiry | | 201 new active subscription |
| SUB-12 | P1 | F | Cancel own subscription | `PATCH .../cancel` | 200; status `cancelled`; access remains to `endDate` |
| SUB-13 | P1 | N | Cancel someone else's | U2 cancels U1's | 403 |
| SUB-14 | P2 | N | Cancel already cancelled | | 409 or idempotent 200; document |
| SUB-15 | P2 | N | Cancel nonexistent | | 404 |
| SUB-16 | P1 | F | `GET /subscriptions/me` | | Only the caller's rows |
| SUB-17 | P2 | F | `me` with zero subscriptions | | 200 empty |
| SUB-18 | P1 | I | Tier deleted/changed while subscribing | race with tier delete | Consistent: either subscribed (delete rejected) or subscribe 404; no orphan |
| SUB-19 | P2 | N | Tier price changed between page load and subscribe | | Charged current price; response states amount |
| SUB-20 | P2 | N | Client-supplied amount/status in body | `status:"active"`, `amount:0` | Ignored |

## 5. M4: Marketplace items (`ITEM`)

| ID | Pri | Type | Scenario | Input | Expected |
|---|---|---|---|---|---|
| ITEM-01 | P1 | F | Create commission item | C1 | 201 |
| ITEM-02 | P1 | N | User (non-creator) creates | U1 | 403 |
| ITEM-03 | P1 | N | Invalid `item_type` | `"weapon"` | 400 |
| ITEM-04 | P1 | N | Creator creates `skin` type | C1 `item_type:"skin"` | Per policy (admin-only by default): 403 |
| ITEM-05 | P1 | F | Admin creates skin | A1 | 201 |
| ITEM-06 | P1 | B | Price 0, negative, 2 decimals, 3 decimals, max | | Same rules as tiers |
| ITEM-07 | P2 | N | Missing `itemName` | | 400 |
| ITEM-08 | P2 | B | `mediaUrl` max length / invalid URL | | 400 for invalid; max boundary respected |
| ITEM-09 | P1 | F | List items (public), filter `item_type` | | 200 correct filter |
| ITEM-10 | P1 | F | Update own item | | 200 |
| ITEM-11 | P1 | N | Update someone else's | | 403 |
| ITEM-12 | P1 | N | Delete item with existing purchases | | 409 or soft delete; no FK 500; purchase history intact |
| ITEM-13 | P1 | F | Delete item with no purchases | | 200 |
| ITEM-14 | P2 | F | Price change does not alter past purchases | | Past `amount` unchanged |
| ITEM-15 | P2 | N | Delete a skin that users own | | Owners keep their applied skin or fall back gracefully; defined behaviour, no crash |
| ITEM-16 | P2 | S | XSS/SQLi in name/description | | Stored inert, escaped on output |

## 6. M4: Purchases and tips (`PUR`, `TIP`)

| ID | Pri | Type | Scenario | Input | Expected |
|---|---|---|---|---|---|
| PUR-01 | P1 | F | Buy item (MYR) | U1 `{itemId}` | 201; `paymentStatus:paid`; `externalGatewayRef` set; `amount` = price |
| PUR-02 | P1 | F | Buy in USD | `currency:"USD"` | `amount` stored in MYR per config rate; response shows charged currency |
| PUR-03 | P1 | N | Unsupported currency | `"XYZ"` | 422 |
| PUR-04 | P1 | N | Lowercase / empty / null currency | `"usd"`, `""`, `null` | Normalised or 400; default MYR when omitted |
| PUR-05 | P1 | N | Nonexistent item | | 404 |
| PUR-06 | P1 | N | Payment failure | `X-Mock-Payment: fail` | 201; `data.purchase.paymentStatus: failed`; failed Purchase row persisted; nothing granted |
| PUR-07 | P1 | N | Unauthenticated / suspended / banned | | 401 / 403 / 403 |
| PUR-08 | P1 | N | Buy own item | C1 | 422 or allowed; document |
| PUR-09 | P1 | C | Duplicate simultaneous purchase of a one-time item (skin) | parallel x2 | Single paid Purchase (or documented repeat policy); no double charge |
| PUR-10 | P2 | B | Rounding in conversion | JPY 1 yen, USD 0.01 | No zero/negative base amount; consistent rounding |
| PUR-11 | P1 | F | `GET /api/v1/purchases/me` | | Only caller's; newest first |
| PUR-12 | P1 | N | Read another user's purchases by id | U2 requests U1's | 403/404 |
| PUR-13 | P2 | F | Platform fee 6% computed | RM 100 | `platformFeeMYR` = 6.00 |
| PUR-14 | P2 | B | Fee rounding | RM 0.01, RM 33.33 | Rounded to 2 dp, fee <= amount |
| PUR-15 | P2 | N | Client-supplied `amount`, `paymentStatus` | | Ignored |
| TIP-01 | P1 | F | Tip a creator | U1 `{creatorId, amount:5, currency}` | 201; Tip row persisted with `paymentStatus: paid` |
| TIP-02 | P1 | F | Repeat tip to same creator | | Another Tip row; no marketplace item created |
| TIP-03 | P1 | B | Amount 0, negative, 0.01, huge | | 400 for <=0 or over max; 201 otherwise |
| TIP-04 | P1 | N | Tip nonexistent / non-creator user | `creatorId` of U2 | 404 / 422 |
| TIP-05 | P2 | N | Tip self | | 422 or allowed; document |
| TIP-06 | P1 | N | Tip with failed payment | `X-Mock-Payment: fail` | 201; `data.tip.paymentStatus: failed`; failed Tip row persisted |
| TIP-07 | P2 | N | Non-numeric amount | `"five"` | 400 |

## 7. Payment gateway, mock provider (`PAY`)

| ID | Pri | Type | Scenario | Input | Expected |
|---|---|---|---|---|---|
| PAY-01 | P1 | F | Charge each supported currency | MYR, USD, SGD, JPY, EUR | `paid`; converted base amount matches config |
| PAY-02 | P1 | F | `ref` format and uniqueness | 1000 charges | All unique, match `mock_<ts>_<rand>` |
| PAY-03 | P1 | F | Routing by country | MY, SG, US, JP | `route` as configured per country/currency |
| PAY-04 | P2 | N | Unknown/missing country | | Default route, no crash |
| PAY-05 | P1 | N | Deterministic failure trigger | the documented trigger | `failed`, no side effects |
| PAY-06 | P1 | F | Refund a paid charge | `refund({ref})` | `refunded` |
| PAY-07 | P1 | N | Refund unknown ref / already refunded | | Error, idempotent |
| PAY-08 | P1 | B | Amount 0 / negative / NaN / Infinity / string | | Rejected |
| PAY-09 | P2 | B | Very large amount | | Rejected above limit; no float precision loss |
| PAY-10 | P1 | F | Mock-only charge path | `PAYMENT_PROVIDER=mock` / unset / `bogus` | Ignored; all routes use `services/payments.js`; no provider switch exists |
| PAY-11 | P2 | F | No secrets in logs or responses | | Pass |
| PAY-12 | P1 | C | Same charge request retried (network retry) | same idempotency key if implemented | One charge |
| PAY-13 | P3 | F | (Potential) Stripe test mode parity | same tests PAY-01..08 | Same interface results |

## 8. M5: Feed posts (`POST`)

| ID | Pri | Type | Scenario | Input | Expected |
|---|---|---|---|---|---|
| POST-01 | P1 | F | Create text post | U1 `postContent` | 201; `authorId`=U1 |
| POST-02 | P1 | B | Length: 1 char, max, max+1 | | 201, 201, 400 |
| POST-03 | P1 | N | Empty / whitespace content | | 400 |
| POST-04 | P1 | F | Post with media URL only? | `postContent` empty, media set | Per spec; document |
| POST-05 | P1 | F | Attach valid `artworkId` / `contentId` | | 201 |
| POST-06 | P1 | N | Attach nonexistent `artworkId` | 9999 | 400/404 |
| POST-07 | P2 | N | Attach other creator's content | | Allowed (sharing) or 403; document |
| POST-08 | P1 | N | Spoof `authorId` | body `authorId:U2` | Ignored |
| POST-09 | P1 | F | Get single post | | 200 |
| POST-10 | P1 | N | Get deleted/nonexistent post | | 404 |
| POST-11 | P1 | F | Update own post | | 200; `updatedAt` changed; `authorId` unchanged |
| POST-12 | P1 | N | Update others' post | | 403 |
| POST-13 | P1 | N | Update non-editable fields | `authorId`, `createdAt` | Ignored |
| POST-14 | P1 | F | Delete own / admin deletes any | | 200 / 200 |
| POST-15 | P1 | N | Delete others' post (non-admin) | | 403 |
| POST-16 | P2 | F | Deleting post removes its FeedSuggestion rows | | No orphans |
| POST-17 | P2 | I | Deleting referenced Content/Artwork | | Post survives with null reference or blocked; no FK 500 |
| POST-18 | P2 | S | XSS/SQLi/HTML in content | | Inert, escaped on render |
| POST-19 | P2 | F | Hashtags, mentions, URLs, emoji | | Stored intact |
| POST-20 | P2 | C | Edit and delete simultaneously | | Consistent final state |

## 9. M5: Feed retrieval and suggestions (`FEED`)

| ID | Pri | Type | Scenario | Setup | Expected |
|---|---|---|---|---|---|
| FEED-01 | P1 | F | Default feed newest first | 30 posts | Descending `createdAt`; `data.length <= limit`; `meta.total` counts posts + ads |
| FEED-02 | P1 | B | No posts but active ads | no posts | 200; `data` contains only active ads; `meta.total` equals ad count |
| FEED-03 | P1 | B | Posts with identical `createdAt` | | Stable tiebreak (id), no duplicates/skips across pages |
| FEED-04 | P1 | F | New post appears while paging | | No duplicate entries across pages; post pages advance by `limit - adSlots` |
| FEED-05 | P1 | F | `sort=relevance` logged in | | Ordered by `relevanceScore` desc |
| FEED-06 | P1 | N | `sort=relevance` anonymous | | Falls back to newest, 200 |
| FEED-07 | P1 | N | Invalid `sort` value | | 400 or default |
| FEED-08 | P1 | F | Suggestion scoring rule | subscribed creator's post vs other | Higher score for subscribed (per documented formula) |
| FEED-09 | P1 | F | Ads interleaved by `frequency` | frequency 5, 20 posts | Ad slot every 5th; only active, in-window ads; total entries still bounded by `limit` |
| FEED-10 | P1 | N | Ended/paused/draft ads never shown | | Not in feed |
| FEED-11 | P2 | B | No active ads | | Feed unaffected |
| FEED-12 | P2 | B | Frequency 0, 1, negative, huge | | 0/negative rejected on create; 1 = every slot; no infinite loop |
| FEED-13 | P1 | F | Deleted post not in feed | | Absent |
| FEED-14 | P1 | F | Banned/suspended author's posts | | Per policy: hidden or shown; document |
| FEED-15 | P2 | P | Feed with 10,000 posts | | Response time within target; query uses index |
| FEED-16 | P2 | F | Suggestion regeneration idempotent | run twice | No duplicate suggestion rows |

## 9a. M5 social gating (`GATE`)

| ID | Pri | Type | Scenario | Setup / Input | Expected |
|---|---|---|---|---|---|
| GATE-01 | P1 | F | Locked list entries expose only the teaser shape | Anonymous `GET /feed`, `/posts`, `/creators/:id/posts` with a `requiredTierId` post | `locked:true`, `teaser`, `access.reason='SUBSCRIPTION_REQUIRED'`; no `postContent`/`mediaUrl`/`contentId`/`artworkId` |
| GATE-02 | P1 | N | Locked detail read is denied without leaking content | Anonymous or non-subscriber `GET /posts/:id` | 403 `CONTENT_LOCKED`; `error.details` carries tier id/name/price/reason; no body, content, or media key |
| GATE-03 | P1 | F | Creator and admin bypass | Author or admin `GET /posts/:id` | 200; full post content returned |
| GATE-04 | P1 | F | Higher-or-equal same-creator tier unlocks | Subscriber to a paid tier of the same creator reads a lower/equal-priced gated post | 200; full content unlocked |
| GATE-05 | P1 | N | Lower-tier subscription does not unlock higher-priced post | Subscriber to a lower tier of the same creator reads a higher-priced post | 403 `CONTENT_LOCKED` |
| GATE-06 | P1 | B | Cancelled but unexpired subscription keeps access | Cancel a subscription whose `endDate` is in the future, then read the post | 200 until `endDate` |
| GATE-07 | P1 | F | Creator access/posts snapshots are actor-aware | `GET /creators/:id/access` and `/posts` anonymous vs authenticated | 200 with `hasAccess`, `activeTierIds`, `maxTierPrice`, `following`, `followerCount`, `tiers[]`; posts are `{ data, meta }` with locked/unlocked shapes |
| GATE-08 | P1 | B | Expired subscription loses access | Subscription cancelled with `endDate` in the past | 403 `CONTENT_LOCKED` |

## 10. M6: Forum (`FOR`)

| ID | Pri | Type | Scenario | Input | Expected |
|---|---|---|---|---|---|
| FOR-01 | P1 | F | List categories (public) | | 200 |
| FOR-02 | P1 | F | Verified user creates category and becomes scoped owner | U1 | 201; `forum_owner` grant on the new category |
| FOR-03 | P1 | N | Pending/banned user creates category | S1/B1 | 403 |
| FOR-04 | P1 | N | Duplicate / empty / over-length category name | | 409 or allowed / 400 / 400 |
| FOR-05 | P1 | F | Create thread | U1 valid category | 201; `creatorId`=U1 |
| FOR-06 | P1 | N | Nonexistent / missing / non-numeric `categoryId` | | 400/404 |
| FOR-07 | P1 | B | Title 1 char, max, max+1; empty | | 201, 201, 400, 400 |
| FOR-08 | P1 | B | Body empty, very large (65,535 / TEXT limit) | | 400 / rejected cleanly (no 500) |
| FOR-09 | P1 | F | List threads by category | | Only that category's threads; paginated |
| FOR-10 | P1 | F | Search `q` matches title | `q=genshin` | Case-insensitive matches |
| FOR-11 | P1 | S | `q` with `%`, `_`, quotes, SQL | `q=' OR 1=1 --` | Treated as text; no injection; wildcards escaped |
| FOR-12 | P2 | B | `q` empty / very long / unicode | | Sensible results, no crash |
| FOR-13 | P1 | F | Get single thread | | 200 |
| FOR-14 | P1 | F | Update own thread | | 200; `updatedAt` changed; `categoryId` change rules documented |
| FOR-15 | P1 | N | Update others' thread | | 403 |
| FOR-16 | P1 | F | Delete own / admin any | | 200 |
| FOR-17 | P1 | N | Delete others' (non-admin) | | 403 |
| FOR-18 | P1 | N | Suspended/banned creates thread | | 403 |
| FOR-19 | P2 | F | Moving thread to nonexistent category | | 400/404 |
| FOR-20 | P2 | I | Delete category with threads | | 409 (or cascade, documented); no FK 500 |
| FOR-21 | P2 | S | XSS in title/body | | Inert, escaped on render |
| FOR-22 | P2 | F | Category with zero threads | | 200 empty list |

## 10a. Engagement and forum replies (`ENG`)

| ID | Pri | Type | Scenario | Setup / Input | Expected |
|---|---|---|---|---|---|
| ENG-01 | P1 | F | List comments by target | `GET /comments?targetType=feed_post&targetId=<id>` | 200; paginated comments with author identity |
| ENG-02 | P1 | F | Create comment and one-level reply | Verified user `POST /comments` with optional `parentId` | 201; reply nested under parent; one level only |
| ENG-03 | P1 | N | Delete comment ownership | Owner and non-owner `DELETE /comments/:id` | Owner 200; non-owner 403/404 |
| ENG-04 | P1 | F | Like is idempotent and removable | `PUT /likes` twice, then `DELETE /likes` with `{ targetType, targetId }` | One like row; removal clears it and counts |
| ENG-05 | P1 | F | Follow/unfollow | `PUT`/`DELETE /follows/:id` | Follower count and `following` flag update; self-follow rejected |
| ENG-06 | P1 | F | Share a post | Verified `POST /posts/:id/share` | 201; share row recorded and post `shareCount` incremented |
| ENG-07 | P1 | F | List forum replies with authors | `GET /forum/threads/:id/replies` | 200; paginated replies with `{ id, username, displayName, avatarUrl }` authors |
| ENG-08 | P1 | F | Create/delete forum reply | Verified `POST /forum/threads/:id/replies`, owner/admin `DELETE .../replies/:replyId` | 201/200; only owner or admin can delete |
| ENG-09 | P1 | U | Engagement UI gates | Anonymous and unverified users view feed/post engagement controls | Controls disabled or prompt sign-in/verification; no engagement API calls |
| ENG-10 | P1 | N | Unsupported targets and anonymous writes | Unsupported `targetType`, anonymous write for comments/likes/shares | 400/401; no rows created |

## 11. M8: Admin (`ADM`, `SKIN`)

### 11.1 Ads

| ID | Pri | Type | Scenario | Input | Expected |
|---|---|---|---|---|---|
| ADM-01 | P1 | F | Create ad | A1 | 201; `adminId`=A1 |
| ADM-02 | P1 | N | Non-admin create / unauthenticated | | 403 / 401 |
| ADM-03 | P1 | B | `endDate` before / equal / after `startDate` | | 400 / 400 (or allowed, document) / 201 |
| ADM-04 | P1 | N | Invalid / missing dates, wrong format | | 400 |
| ADM-05 | P1 | N | Invalid `status` | | 400 |
| ADM-06 | P1 | B | `frequency` 0, -1, 1, huge, non-int | | Rules per FEED-12 |
| ADM-07 | P2 | B | Title/content max and max+1 | | 201 / 400 |
| ADM-08 | P1 | F | List ads, filter by status | | Correct filter, paginated |
| ADM-09 | P1 | F | Update ad | | 200 |
| ADM-10 | P1 | N | Update nonexistent ad | | 404 |
| ADM-11 | P1 | F | Delete ad | | 200; removed from feed and public list |
| ADM-12 | P1 | I | Delete ad referenced by FeedSuggestion | | No FK 500; suggestions cleaned or nulled |
| ADM-13 | P1 | F | `/api/v1/ads/active` shows only active in window | draft, paused, ended, future, current | Only the current active one |
| ADM-14 | P1 | B | Ad exactly at `startDate` and `endDate` instants | | Deterministic inclusive/exclusive rule |
| ADM-15 | P2 | F | Status auto-expiry | `endDate` passes | Not served; status `ended` (if implemented) |
| ADM-16 | P2 | F | Different admins edit each other's ads | A2 edits A1's | 200 |
| ADM-17 | P2 | S | XSS in ad title/content/`mediaUrl` (`javascript:` URL) | | Rejected or inert |

### 11.2 User status

| ID | Pri | Type | Scenario | Input | Expected |
|---|---|---|---|---|---|
| ADM-20 | P1 | F | Suspend, ban, reactivate | A1 | 200 each; takes effect immediately (AUTH-11) |
| ADM-21 | P1 | N | Invalid status value | `"deleted"` | 400 |
| ADM-22 | P1 | N | Admin changes own status | A1 on A1 | 403/422 |
| ADM-23 | P1 | N | Nonexistent user | | 404 |
| ADM-24 | P1 | N | Non-admin | | 403 |
| ADM-25 | P2 | F | Admin changes another admin's status | A1 on A2 | Per policy; document |
| ADM-26 | P2 | F | Same status again | | Idempotent 200 |
| ADM-27 | P2 | F | Banned user's active subscriptions / content | | Defined behaviour; no crash |
| ADM-28 | P2 | N | Last remaining admin cannot be banned | | Guarded |

### 11.3 Skins

| ID | Pri | Type | Scenario | Input | Expected |
|---|---|---|---|---|---|
| SKIN-01 | P1 | F | List skins | | Only `item_type='skin'` |
| SKIN-02 | P1 | F | Buy then apply | U1 | 200; `profile_skin` set |
| SKIN-03 | P1 | N | Apply unowned skin | | 403 |
| SKIN-04 | P1 | N | Apply item that is not a skin | tip/commission id | 400/422 |
| SKIN-05 | P1 | N | Apply with `failed` or `pending` purchase | | 403 |
| SKIN-06 | P1 | N | Apply nonexistent item | | 404 |
| SKIN-07 | P1 | F | Switch between two owned skins | | 200; latest wins |
| SKIN-08 | P1 | F | Reset to default | `DELETE` | 200; `profile_skin` null/default |
| SKIN-09 | P1 | N | Unauthenticated / suspended | | 401 / 403 |
| SKIN-10 | P2 | F | Skin visible to other users on profile | | Reads same value |
| SKIN-11 | P2 | N | Refunded skin purchase while applied | | Skin removed or flagged; defined behaviour |
| SKIN-12 | P2 | S | Tamper `profile_skin` via another endpoint | | Not possible |

### 11.4 Roles and grants (`ROL`)

| ID | Pri | Type | Scenario | Input | Expected |
|---|---|---|---|---|---|
| ROL-01 | P1 | F | List active role grants | A1 `GET /api/v1/admin/users/:id/roles` | 200; only active grants with `roleName`, `scopeType`, `scopeId`, `assignedAt` |
| ROL-02 | P1 | F | Grant scoped forum moderator | A1/FO1 `POST .../roles` `{ roleName:'forum_moderator', scopeType:'forum_category', scopeId:Forum#1 }` | 201; grant visible in ROL-01 |
| ROL-03 | P1 | N | Scoped role without scope | `roleName:'forum_owner'`, no `scopeId` | 400 |
| ROL-04 | P1 | N | Post moderator below floors | active user younger than 30 days or fewer than 50 approved posts | 422 `ELIGIBILITY_FAILED` |
| ROL-05 | P1 | N | Last admin revoke/status change | A1 revokes own `admin` or bans self | 409 `LAST_ADMIN_PROTECTED` / 400 self-status |
| ROL-06 | P1 | F | Owner exit promotes moderator | FO1 leaves Forum #1 with FM1 present | 200; `promoted.id=FM1`, owner grant transferred |
| ROL-07 | P1 | N | Owner exit without replacement | FO1 leaves with no other owner/moderator, `confirm` omitted | 409 `FORUM_WITHOUT_OWNER` |
| ROL-08 | P1 | F | Owner exit with confirmation deletes forum | Same with `confirm:true` | 200; `deleted:true`, category gone |
| ROL-09 | P1 | F | Role change takes effect without re-login | Grant/revoke role, reuse existing token | Next request uses updated `req.actor.roles` |
| ROL-10 | P1 | S | Legacy JWT role cannot elevate | Token with `role:'admin'` but no admin grant | Admin endpoints 403 |

### 11.5 Moderation and reports (`MOD`)

| ID | Pri | Type | Scenario | Input | Expected |
|---|---|---|---|---|---|
| MOD-01 | P1 | F | Report a feed post | U1 `POST /api/v1/moderation/reports` valid `feed_post` | 201; `status:'open'`, reporter/target recorded |
| MOD-02 | P1 | N | Report reason too short | `reason:'bad'` | 400 |
| MOD-03 | P1 | N | Self-report / missing target | own content or id 9999 | 400 / 404 |
| MOD-04 | P1 | F | Scoped moderator report queue | FM1 `GET /moderation/reports` | Only reports for Forum #1 targets |
| MOD-05 | P1 | F | Resolve report notifies reporter | M1/A1 `PATCH .../reports/:id` `status:'resolved'` | 200; reporter notification `report.resolved` |
| MOD-06 | P1 | N | Ordinary user resolves report | U1 `PATCH .../reports/:id` | 403 |
| MOD-07 | P1 | F | Hide feed post syncs linked thread | `PATCH /moderation/posts/:id` `moderationStatus:'hidden'` | 200; linked thread hidden |
| MOD-08 | P1 | F | Hide forum thread syncs linked post | `PATCH /forum/threads/:id/moderate` `moderationStatus:'hidden'` | 200; linked post hidden |
| MOD-09 | P1 | N | Scoped moderator acts outside category | FM1 moderates Forum #2 thread | 403 |
| MOD-10 | P2 | F | List moderators includes scoped roles | `GET /moderation/moderators` | Entries include `postModerator`, `forumOwner`, `forums[].role` |

### 11.6 Notifications (`NOT`)

| ID | Pri | Type | Scenario | Input | Expected |
|---|---|---|---|---|---|
| NOT-01 | P1 | F | List own notifications | U1 `GET /api/v1/notifications` | 200; only U1 rows, paginated |
| NOT-02 | P1 | F | Unread count | U1 `GET /notifications/unread-count` | 200; `{ data: { count } }` matches unread rows |
| NOT-03 | P1 | F | Mark selected read | `POST /notifications/read` `{ ids:[...] }` | 200; `{ updated:n }`, only selected rows read |
| NOT-04 | P1 | F | Mark all read | `POST /notifications/read` `{}` | 200; all U1 unread rows read |
| NOT-05 | P1 | F | Lifecycle notification types | role grant, report resolution, post/thread moderation | Matching `role.granted`, `report.resolved`, `post.moderated`/`forum.thread.moderated` rows |
| NOT-06 | P1 | F | Violation notice content | Three confirmations in 90 days for one user | Target receives `violation.confirmed` with payload `reportId`, `violationId`, category, count, and action; bell renders localized text or fallback |

### 11.7 Moderation enforcement (`MOD`, continued)

| ID | Pri | Type | Scenario | Setup / Input | Expected |
|---|---|---|---|---|---|
| MOD-11 | P1 | F | Repeated violations trigger auto-ban | Confirm three reports for one attributed user inside 90 days | Third action returns `accountStatus:'ban'`, sets user `banned`, records three violation rows, and notifies reporter/target |
| MOD-12 | P1 | N | Duplicate confirmation is rejected | Confirm the same report twice | Second call 409 `CONFLICT`; no duplicate violation row |
| MOD-13 | P1 | S | Restricted moderation actions require admin | Moderator calls confirm with `suspend`/`ban`, evidence preservation, and legal case endpoints | 403 for each admin-only action; no status, evidence, or case row created by the moderator |
| MOD-14 | P1 | F | Evidence preservation | Admin `POST /moderation/reports/:id/evidence` with text/media/url/document kind | 201; snapshot, `sha256`, capturer, and legal hold persisted; audit recorded |
| MOD-15 | P1 | F | Legal packet creation and listing | Admin `POST /moderation/legal-cases` with unique report IDs, then `GET /moderation/legal-cases` | 201 immutable snapshot with reference/hash and case items; 200 paginated list; non-admin 403 |
| MOD-16 | P1 | F | Legal packet export formats | Admin `GET /moderation/legal-cases/:id/export?format=json|csv` and `format=pdf` | 200 JSON and quoted CSV with `Content-Disposition: attachment`; 400 for unsupported format |
| MOD-17 | P1 | F | Own violation summary | Banned or warned user `GET /moderation/violations/me` | 200 with `count`, `recent`, 90-day window, ban threshold, account status, and latest action fields |

## 11a. Creator dashboard reporting (`CRE`)

Reporting only: supporter list is read-only; no payouts, withdrawals, provider actions, or complimentary grants.

| ID | Pri | Type | Scenario | Setup / Input | Expected |
|---|---|---|---|---|---|
| CRE-01 | P1 | S | Creator dashboard role gate | Anonymous, plain user, and creator call the four `/creator/dashboard/*` routes | 401 anonymous; 403 plain user; 200 creator within date range |
| CRE-02 | P1 | F | Overview aggregates are creator-scoped | Creator with tiers, subscriptions, tips, purchases, follows | 200 with supporter counts, tier/item counts, revenue totals, follower count, and range |
| CRE-03 | P1 | F | Supporters list is read-only and paginated | Creator `GET /creator/dashboard/supporters` with filters/page | 200 `{ data, meta }` with identity, tier, and dates; no grant/payout action exposed |
| CRE-04 | P1 | F | Income totals and breakdown | Creator `GET /creator/dashboard/income` | 200 with totals, by-currency breakdown, and time series |
| CRE-05 | P1 | F | Activity is creator-scoped | Creator `GET /creator/dashboard/activity` | 200 paginated typed events; another creator's events absent |
| CRE-06 | P1 | U | Dashboard UI load/refresh/states | Render `CreatorDashboardPage` with mocked APIs; refresh, fail, and empty responses | All sections load; refresh refetches; errors and empty states retry cleanly |

## 12. Mock layer and integration (`MOCK`, `INT`)

| ID | Pri | Type | Scenario | Expected |
|---|---|---|---|---|
| MOCK-01 | P1 | F | Seed script is repeatable | Running twice yields the same data, no duplicate-key errors |
| MOCK-02 | P1 | F | `/mock/users/:id`, `/content/:id`, `/artwork/:id` | 200 for seeded ids, 404 otherwise |
| MOCK-03 | P1 | F | Swap mock auth for JWT-style middleware | All AUTH-xx still pass with no route changes |
| MOCK-04 | P1 | F | Stub endpoints disabled in production mode | 404 |
| MOCK-05 | P2 | F | `schema.sql` applies cleanly on empty DB, FKs all resolve | Pass |
| INT-01 | P1 | I | Full subscription flow | Creator makes tier -> fan subscribes (paid) -> access true -> cancel -> access until endDate |
| INT-02 | P1 | I | Full skin flow | Admin creates skin -> user buys -> applies -> profile shows skin |
| INT-03 | P1 | I | Full feed flow | Post created -> appears in feed -> edited -> deleted -> gone |
| INT-04 | P1 | I | Ad flow | Admin creates active ad -> appears in feed and `/ads/active` -> paused -> disappears |
| INT-05 | P1 | I | Ban flow | Admin bans user -> their writes blocked across M4/M5/M6 |
| INT-06 | P1 | I | Failed payment leaves clean state | No subscription, no skin ownership, no orphan rows |
| INT-07 | P1 | I | Transaction atomicity | Force failure after charge, before DB write | No half-created records; charge flagged/refunded |
| INT-08 | P2 | I | Deleting a user's data referenced across modules (if M1 delete exists later) | Defined FK behaviour |
| INT-09 | P2 | I | Timezone consistency | Server and DB in different timezones | `endDate`, ad windows behave consistently (use UTC) |

## 13. Database integrity (`DB`)

| ID | Pri | Type | Scenario | Expected |
|---|---|---|---|---|
| DB-01 | P1 | F | Every FK in the Primary/Foreign Key Summary exists and is enforced | Insert with bad FK fails |
| DB-02 | P1 | F | Nullable FKs (FeedPost.content_id/artwork_id, FeedSuggestion.post_id/ad_id) accept NULL | Pass |
| DB-03 | P1 | F | Exactly-one rule for FeedSuggestion (post or ad, not both null) | Enforced by app or CHECK |
| DB-04 | P2 | F | Charset/collation utf8mb4 for all text columns | Emoji round-trips |
| DB-05 | P2 | F | Indexes exist on FK and filter columns (`creator_id`, `category_id`, `status`, `created_at`) | EXPLAIN shows index use |
| DB-06 | P2 | F | Connection pool exhaustion | 100 concurrent requests | No hang; errors are 503/500 JSON, recovery after load |
| DB-07 | P2 | F | Migration/seed rollback | Clean |
| DB-08 | P1 | F | Wipe/reseed guards reject production, disabled opt-in, invalid schema name, and mismatched confirmation | 403/400 with `DB_RESET_*` codes; no reset attempted |
| DB-09 | P1 | F | Dev reset API requires admin and literal `confirm: true` | 401/403/400 without side effects; success delegates to the shared service |
| DB-10 | P1 | I | CLI/API full reset drops/recreates the DB, migrates, then loads `seed.sql` | `users=2000`, `items=3020`, `tiers=1022`, `purchases=12010`, `posts=15000`; mint a new dev token |

## 14. Security (`SEC`)

| ID | Pri | Type | Scenario | Expected |
|---|---|---|---|---|
| SEC-01 | P1 | S | SQL injection in every query param and body string (use payloads: `' OR 1=1--`, `1; DROP TABLE`) | All rejected/inert |
| SEC-02 | P1 | S | Stored XSS on every free-text field (tier, item, post, thread, ad) | Escaped in React; API returns raw text with correct JSON type |
| SEC-03 | P1 | S | IDOR sweep: for every `:id` endpoint, call as a different user | 403/404 as specified |
| SEC-04 | P1 | S | Mass assignment: send `role`, `accountStatus`, `creatorId`, `amount`, `paymentStatus` | Ignored |
| SEC-05 | P1 | S | `password_hash` never present in any response (joins included) | Pass |
| SEC-06 | P1 | S | Privilege escalation via header/body | Not possible (AUTH-05) |
| SEC-07 | P2 | S | CORS only allows the frontend origin | Pass |
| SEC-08 | P2 | S | Rate limiting on purchase/subscribe/post (if implemented) | 429 after threshold |
| SEC-09 | P2 | S | Oversized payload (10 MB JSON) | 413, no crash |
| SEC-10 | P2 | S | Security headers (helmet) present | Pass |
| SEC-11 | P2 | S | Error responses leak no stack/SQL/paths | Pass |
| SEC-12 | P2 | S | `.env`, keys, secrets absent from repo and bundle | Pass |
| SEC-13 | P2 | S | `javascript:` / `data:` URLs in `mediaUrl` | Rejected |
| SEC-14 | P2 | S | Paywall bypass: fetch gated content endpoint directly without subscription (once M2 exists) | 403 |

## 15. Frontend and UX (`UI`)

| ID | Pri | Type | Scenario | Expected |
|---|---|---|---|---|
| UI-01 | P1 | U | Each list page shows loading, empty and error states | Pass |
| UI-02 | P1 | U | Forms validate client-side and show server errors under the right field | Pass |
| UI-03 | P1 | U | Double-submit prevented (button disabled while pending) | One request |
| UI-04 | P1 | U | Admin pages hidden for non-admins and API still enforces | Pass |
| UI-05 | P1 | U | Creator pages hidden for plain users | Pass |
| UI-06 | P1 | U | Checkout: currency selector, converted preview, success and failure screens | Pass |
| UI-07 | P1 | U | Failed payment shows a clear message and allows retry | Pass |
| UI-08 | P1 | U | Subscribe button states: subscribe / subscribed / cancel / expired | Match backend state |
| UI-09 | P1 | U | User-generated text containing `<script>` renders as text | Pass |
| UI-10 | P1 | U | Long unbroken strings, very long titles, 500-char posts | No layout break |
| UI-11 | P1 | U | Unicode/emoji/RTL render correctly | Pass |
| UI-12 | P1 | U | Responsive at 360, 768, 1280, 1920 px | No overflow, usable |
| UI-13 | P2 | U | Pagination controls: first/last page, out-of-range page | Pass |
| UI-14 | P2 | U | Feed infinite scroll / paging does not duplicate items | Pass |
| UI-15 | P2 | U | Session/role change mid-session (admin demotes self not possible; user banned) | UI shows error and logs out or blocks gracefully |
| UI-16 | P2 | U | Back/forward, refresh on deep links (`/forum/threads/5`) | Page restores |
| UI-17 | P2 | U | Keyboard navigation, focus order, labels on inputs, contrast | Basic accessibility pass |
| UI-18 | P2 | U | Network offline / API 500 / slow (3G throttle) | Error banner, no blank page |
| UI-19 | P2 | U | Browsers: latest Chrome, Firefox, Edge, Safari | Pass |
| UI-20 | P2 | U | Skin picker shows owned vs purchasable; applying updates profile preview | Pass |
| UI-21 | P3 | U | Unsaved-changes warning on forms | Pass |
| UI-22 | P1 | U | Header nav renders four groups: Explore, Community, My space, Operations; no duplicate forum-management link | Pass |
| UI-23 | P1 | U | Verified-only nav links are hidden until `accountStatus === 'active'`; `/` and `/forum` use exact active matching | Pass |
| UI-24 | P1 | U | Forum dialogs are labelled, trap focus, close on Escape/backdrop, restore focus, and lock body scroll | Pass |
| UI-25 | P1 | U | Forum create/edit/delete/moderation actions call the API only after dialog confirmation and show status feedback | Pass |
| UI-26 | P2 | U | Forum report action uses the modal `ReportForm` variant and shows a success status dialog | Pass |

## 15a. Frontend social flows (`UI`, continued)

| ID | Pri | Type | Scenario | Expected |
|---|---|---|---|---|
| UI-27 | P1 | U | `AuthorLink` destinations on posts, cards, and forum replies | Handle-based links point to `/u/:username`; no-handle fallback is `/posts?authorId=<id>`; author identity is serialized with `id`, `username`, `displayName`, `avatarUrl` |
| UI-28 | P1 | U | Locked list card and detail paywall | Locked posts render `LockedPostCard` teasers only; `CONTENT_LOCKED` detail shows the tier paywall without rendering full content |
| UI-29 | P1 | U | Engagement controls and `CommentModal` | Feed/post cards expose like/comment/share with count and busy states; comment modal creates, nests, and deletes one-level replies with notices |
| UI-30 | P1 | U | Creator dashboard route and page states | `/creator/dashboard` is creator/admin verified-only; the page shows KPI/section load, refresh, retry, and empty states |
| UI-31 | P1 | U | Tip modal reuse | `/tips` and tier card `onTip(tier)` use the shared `TipForm`/`TipModal`; API errors surface through the existing field/top-level error handling |
| UI-32 | P1 | U | Moderation action controls | Admin/moderator views show confirm/dismiss, severity, and action controls; pending state disables submit and success/error notices render |
| UI-33 | P1 | U | Legal packet tools | Admin can select reports, preserve evidence, prepare a packet, and download JSON/CSV without enabling admin tools for moderators |
| UI-34 | P1 | U | Scam report attribution | Report form supports `scam` and optional `reportedUserId` and submits both fields through the moderation API wrapper |
| UI-35 | P1 | U | Profile violation banner | Own profile shows the latest violation category/action and count from `myViolations()`; users with no violations see no banner |
| UI-36 | P1 | U | Violation notification rendering | Bell renders `payload.text`, localized `violation.confirmed` type labels, and fallback copy for payloads without text |

## 16. Non-functional (`NFR`)

| ID | Pri | Type | Scenario | Target |
|---|---|---|---|---|
| NFR-01 | P2 | P | API p95 response, simple reads, normal load | Set a realistic target (the draft's "10 ms" is only plausible for trivial in-memory calls; agree on e.g. < 300 ms p95) |
| NFR-02 | P2 | P | Load: 100 concurrent users on feed + forum | No errors, stable latency |
| NFR-03 | P2 | P | Soak: 30 min mixed traffic | No memory growth, no leaked DB connections |
| NFR-04 | P2 | F | Graceful DB restart | API recovers without restart |
| NFR-05 | P3 | F | Error logging in standardised format | Each error logged once with request id |
| NFR-06 | P3 | F | Module coupling | Modules import only via service interfaces/routers (code review check) |

---

## 17. Execution plan

| Stage | When | Tests | Gate |
|---|---|---|---|
| 1. Per-module (current branch) | While building | The module's section + AUTH + VAL | All P1 pass before continuing on `Cl3-branch` |
| 2. Payment + skins | Phase 5-2 / 5-3 | PAY, SKIN, PUR, TIP | All P1 pass |
| 3. Integration | Phase 5-5 | INT, MOCK-03, DB, SEC | All P1 pass, P2 triaged |
| 4. UAT | Phase 6 | UI, NFR, INT flows by real testers | Sign-off |
| 5. Regression | Before every merge afterwards | Full automated P1 set | Green |

Suggested tooling: Jest + Supertest for API tests, a seeded test database, Playwright (or Cypress) for UI/E2E, k6 or Artillery for load, OWASP ZAP baseline scan for SEC.

## 18. Results matrix

Current automated suites after the marketplace search refinement (2026-11-25): frontend 56 suites / 295 tests passed in the current UX build worktree; backend 9 suites / 56 tests passed, 16 suites / 68 tests skipped by design. The DB-backed run passed 23/25 suites and 122/124 tests; the two failures are unrelated pre-existing checks in `m6.test.js` and `feed-following-db.test.js`, while `m4.test.js` q tests pass 13/13. The matrix below is the 2026-11-22 historical case-coverage snapshot; evidence and scope notes are in [POST_TEST_REPORT.md](./archive/POST_TEST_REPORT.md) section 5.

| Area | Total | Pass | Fail | Blocked / Not run | Notes |
|---|---:|---:|---:|---:|---|
| AUTH | 15 | 6 | 0 | 9 | |
| VAL | 20 | 6 | 0 | 14 | |
| TIER + ACC | 35 | 12 | 0 | 23 | |
| SUB | 20 | 5 | 0 | 15 | |
| ITEM | 16 | 6 | 0 | 10 | |
| PUR + TIP | 22 | 8 | 0 | 14 | |
| PAY | 13 | 4 | 0 | 9 | |
| POST + FEED | 36 | 12 | 0 | 24 | |
| GATE | 8 | 7 | 0 | 1 | Locked shapes, `CONTENT_LOCKED`, bypass/subscription rules, and creator snapshots; post-`endDate` expiry not automated. |
| FOR | 22 | 11 | 0 | 11 | |
| ENG | 10 | 10 | 0 | 0 | Comments/replies, likes, follows, shares, forum replies, UI gates, and invalid targets. |
| ADM + SKIN | 37 | 15 | 0 | 22 | |
| DASH | 6 | 6 | 0 | 0 | Admin-only access, event dedupe/rollup, aggregates, details, and UI load/refresh. |
| CRE | 6 | 6 | 0 | 0 | Creator role gate, overview, read-only supporters, income, activity, and UI states. |
| ROL | 10 | 5 | 0 | 5 | |
| MOD | 17 | 12 | 0 | 5 | Adds repeated-violation auto-ban, duplicate confirmation, admin-only actions, evidence, legal packets/exports, and own summary. |
| NOT | 6 | 4 | 0 | 2 | Adds violation notice payload/rendering intent. |
| MOCK + INT + DB | 24 | 4 | 0 | 20 | Adds DB reset guard and dev API coverage; full destructive reseed smoke remains manual. |
| SEC | 14 | 4 | 0 | 10 | |
| UI | 36 | 21 | 0 | 15 | Adds moderation action/legal controls, scam attribution, profile banner, and violation notification rendering. |
| NFR | 6 | 0 | 0 | 6 | |
| **Total (historical 2026-11-22)** | **379** | **164** | **0** | **215** | 43.3% of listed cases had passing automated intent coverage at that snapshot. |

## 18a. Admin dashboard metrics (`DASH`)

| ID | Pri | Type | Scenario | Setup / Input | Expected |
|---|---|---|---|---|---|
| DASH-01 | P1 | S | Dashboard endpoints require admin | Anonymous and ordinary user call all four `/admin/dashboard/*` routes | 401 anonymous; 403 ordinary user |
| DASH-02 | P1 | F | Ad event dedupe and rollup | Same visitor posts impression twice and click once for an active ad | First impression 201, duplicate 200 with `recorded:false`, click 201; daily rollup has 1 impression and 1 click |
| DASH-03 | P1 | F | Overview aggregates | Active ad events, reports, seeded request metric row and error log | `ads`, `reports`, and `requests` totals include the seeded rows; rate fields are numeric |
| DASH-04 | P2 | F | Ad performance detail | Admin requests paginated ad performance | 200; the tested ad appears with impressions, clicks, and CTR |
| DASH-05 | P2 | F | Report and error details | Admin requests grouped reports and filtered error logs | 200; grouped report rows and status-filtered error rows are returned |
| DASH-06 | P2 | F | Dashboard UI load/refresh | Render admin dashboard with mocked APIs; click refresh | All sections load; refresh invokes each API again |

## 19. Exit criteria

- 100% of P1 tests pass; no open Critical/High defects.
- 90% or more of P2 pass; every failure has a logged defect with an owner.
- Every "document" decision in this plan (marked "per spec; document") has been resolved and written into `AGENT_GUIDELINE.md` so the tests have one agreed expected result.
- Two runs per CRUD function recorded (assignment testing requirement).
