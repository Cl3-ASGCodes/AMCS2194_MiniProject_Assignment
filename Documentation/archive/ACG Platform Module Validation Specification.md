# ACG Platform: Module Validation Specification

Version 1.0 | 17 Nov 2026 | Historical intent; work continues on current branch `Cl3-branch` | Covers modules M2 to M8 and chat

## 1. Purpose and how to use this sheet

Every new module must pass this sheet before it is considered complete on the current branch (`Cl3-branch`). The reviewer works through Section 2 (global criteria), Section 3 (endpoint test matrix), the module's own part of Section 4, and the Section 5 items that apply, then fills in Section 8.

**Definition of done for a module**

- Every row in Sections 2 and 3 is Pass, or marked Not applicable with a reason.
- The module's Section 4 checks pass in the dev tester smoke suite (`/dev`), including the negative cases.
- Jest passes and the migration runs cleanly on an empty database and on the current dev database.
- Open decisions in Section 7 that affect the module are answered in writing.
- Evidence is attached (smoke suite output, jest summary, sample requests).

## 2. Global acceptance criteria (every module)

### A. Structure

| ID | Criterion | How to verify |
| --- | --- | --- |
| A1 | Folder `modules/<name>/` contains routes, service, schema, listeners and tests; a controller file only if logic is more than pass-through | Directory listing |
| A2 | Mounted with one line in `routes.js`; no edits to shared code except documented additions | `git diff` |
| A3 | Only the service layer touches models; routes and controllers make no database calls | Search routes for model imports |
| A4 | No module imports another module's models; cross-module work goes through service functions or events | Search for `require('../` into other modules |
| A5 | Every route is registered with `openapi.register` | `GET /api/v1/docs.json` lists all routes |

### B. API contract

| ID | Criterion | How to verify |
| --- | --- | --- |
| B1 | Success body is `{ data, meta? }`; list endpoints return `meta` with page, limit, total, hasMore | Sample responses |
| B2 | Errors are `{ error: { code, message, requestId } }` with the right status: 400 VALIDATION, 401, 403, 404, 409, 422, 429 | Section 3 matrix |
| B3 | Every input is validated with zod through `validate()`; unknown fields are ignored and never stored | Send extra fields, check the row |
| B4 | Lists use `pagination()` with a sort allow-list and limit capped at 100 | Request limit=1000 and sort=bogus |
| B5 | Ids in URLs are checked as positive integers | Send abc and -1 |
| B6 | 500 responses are generic: no stack, SQL or file paths | Force an error |
| B7 | Responses never include password hash, tokens, or other users' email, birth date or country | Inspect payloads |

### C. Security

| ID | Criterion | How to verify |
| --- | --- | --- |
| C1 | Every non-public endpoint uses `requireAuth`; public endpoints are listed explicitly in the module spec | Call without token |
| C2 | Role checks use `requireRole`; a role is never read from the request body | Review plus 403 test |
| C3 | Updates and deletes use `assertOwnerOrRole`; a stranger gets 403 (or 404 where existence must stay hidden) | Two-user test |
| C4 | Write endpoints add `requireVerifiedEmail`, which also blocks suspended, banned and deleted accounts | Test with a pending account |
| C5 | Create, upload, report and message endpoints have a rate limit | Exceed the limit, expect 429 |
| C6 | Rich text goes through `sanitize.rich`, plain fields through `sanitize.plain`; public text also passes `moderation.assertCleanText` | Script-tag payload |
| C7 | Storage keys sent by the client are verified with `uploads.assertOwnedKey` before saving | Send another user's key, expect 400 |
| C8 | Mature content respects the age gate (`requireMatureAccess` or `matureAllowed`) | Account without birth date |
| C9 | Updatable fields come from an explicit allow-list (no mass assignment) | Send role, status, userId in a body |
| C10 | Admin and moderator actions call `audit.record` | Audit list shows the entry |

### D. Data

| ID | Criterion | How to verify |
| --- | --- | --- |
| D1 | Every schema change is an umzug migration, safe to re-run, with a documented down step | Run twice on a copy |
| D2 | Columns are snake\_case, primary key named as in the schema, foreign keys have a deliberate ON DELETE rule | `SHOW CREATE TABLE` |
| D3 | Models use `modelBase` with the primary key mapped to the real column | Model file |
| D4 | Every filter, sort and foreign key used by a list query has an index | `EXPLAIN` on the main list query with 10,000 rows |
| D5 | Money is DECIMAL with a CHAR(3) currency; Stripe amounts use minor units; never floats | Review plus fee test cases |
| D6 | Timestamps are stored in UTC | Compare with server time |
| D7 | Searchable text has a FULLTEXT index (ngram) where search is required | Search a Japanese word |

### E. Integration

| ID | Criterion | How to verify |
| --- | --- | --- |
| E1 | Listens to `user.deleted` (hide or disable) and `user.purge` (erase data and files); purge handler is idempotent | Delete a test user, force a purge, run it twice |
| E2 | Uses `notify()` where the user must be told; text is localized | Check the notification row and socket event |
| E3 | Reuses shared services (storage, tags, search, cache, mail) instead of its own copies | Review |
| E4 | Public list endpoints use `cacheResponse` with a short TTL and are invalidated on write | Check X-Cache MISS then HIT, then edit and re-read |
| E5 | Slow work (mail, image processing, translation batches) runs in BullMQ, not in the request | Review |

### F. Quality

| ID | Criterion | How to verify |
| --- | --- | --- |
| F1 | Jest tests cover service logic; supertest covers auth and validation paths | `npm test` |
| F2 | Key flows and negative cases are added to the tester smoke suite | Suite shows PASS |
| F3 | Errors are logged as JSON with the request id; no `console.log` | Read logs |
| F4 | User-facing strings exist in en, ms, zh and ja (backend locales and frontend) | Switch language |
| F5 | ERD changes and module notes are committed under `backend/docs/` | Review |

## 3. Standard endpoint test matrix

Run every row that applies to each endpoint.

| Case | Expected result | Applies to |
| --- | --- | --- |
| No token | 401 UNAUTHORIZED | Protected routes |
| Malformed or expired token | 401 | Protected routes |
| Wrong role | 403 FORBIDDEN | Role-limited routes |
| Account still pending (email unverified) | 403 EMAIL\_NOT\_VERIFIED | Writes |
| Suspended, banned or deleted account | 403 ACCOUNT\_BLOCKED | Writes |
| Missing or invalid field | 400 VALIDATION with the field path in details | All inputs |
| Field over its maximum length or body over 1 MB | 400 | All inputs |
| Non-numeric or negative id | 400 | `:id` routes |
| Unknown id | 404 NOT\_FOUND | `:id` routes |
| Another user's resource, update or delete | 403 | Owned resources |
| Duplicate of a unique value | 409 | Unique fields |
| Request limit exceeded | 429 RATE\_LIMITED | Limited routes |
| page=0, limit=1000, sort=bogus | Page at least 1, limit at most 100, sort ignored | Lists |
| Empty result | 200 with empty data and total 0 | Lists |
| Valid create | 201, row exists, owner is the caller | Create routes |
| Repeated delete | One documented behaviour (404 or 200), consistent everywhere | Delete routes |
| Two simultaneous identical creates | One row, other gets 409 | Unique constraints |
| Script or HTML in a text field | Stored sanitized, never executed | Text inputs |
| SQL-like text in search or filter | No error, no extra rows | Search and filters |

## 4. Module specifications

Paths are proposed. FR numbers refer to the functional requirements list.

### 4.1 Artwork (M3, FR3)

**Tables:** `artwork_posts`; tags through `taggings` (type artwork) and categories through `tags` (type category). `media_url` holds a storage key.

| Endpoint | Access | Behaviour |
| --- | --- | --- |
| POST /artwork | Verified user | Create with title, description, media key (kind artwork), tags, category, visibility, is\_mature |
| GET /artwork | Public | Filter by q, tag, category, creator; sort; paginate; hides non-public posts from those not allowed |
| GET /artwork/:id | Public with visibility rules | Enforces visibility and age gate |
| PATCH /artwork/:id | Owner | Edit details and tag set; media key replacement re-verified |
| DELETE /artwork/:id | Owner, moderator, admin | Removes storage object, detaches tags, feed posts keep working (artwork\_id set to null) |

**Rules:** title 1 to 255 characters; description up to 5,000 sanitized; up to 20 tags of at most 40 characters; images only; visibility is one of public, followers, subscribers, private; response URLs come from `storage.urlFor`.

**Validation checks**

- Create, then list, then filter by tag, edit, stranger edit blocked (403), delete, then 404.
- Subscribers-only and private posts are invisible to anonymous users and strangers.
- Mature post is hidden from an account with no birth date or under age.
- Replacing the tag set removes old taggings.
- Purging a user removes their artwork and files.

### 4.2 Comic and novel reader (M2, FR2)

**Tables:** `contents`, `chapters`, `chapter_pages`; tags type content. Novel text is stored in `chapters.content_body`; comic pages are rows in `chapter_pages`.

| Endpoint | Access | Behaviour |
| --- | --- | --- |
| POST/PATCH/DELETE /contents | Creator | Manage series; cover key kind cover; status draft, published, hidden, removed |
| GET /contents, /contents/:id | Public with rules | Search by text, tag, content\_type; drafts visible only to owner |
| POST/PATCH/DELETE /contents/:id/chapters | Owner | Chapter numbers unique per content; optional scheduled published\_at |
| PUT /chapters/:id/pages | Owner | Ordered pages from verified keys (kind page), with width and height |
| GET /chapters/:id | Public with rules | Returns text or ordered page URLs; supports vertical scroll and page-flip clients |

**Rules:** novel text passes `sanitize.rich`; page numbers are consecutive from 1; locked content (`tier_id` set) requires an active subscription (see decision 2); deleting a series cascades chapters and pages and removes storage files.

**Validation checks**

- Duplicate chapter number returns 409; reordering pages keeps numbers consecutive.
- Draft is hidden from other users; scheduled chapter appears only after its date.
- Locked chapter returns 403 with a clear code for non-subscribers and 200 for subscribers.
- Chapter list endpoint answers MISS then HIT when cached and updates after an edit.
- Search finds Japanese titles.

### 4.3 Payments, subscriptions, tips and commissions (M4, FR4)

**Tables:** `subscription_tiers`, `user_subscriptions`, `marketplace_items`, `purchases`, `tips`, `commissions`. Uses `services/stripe.js` and the webhook events `stripe.<type>`.

| Endpoint | Access | Behaviour |
| --- | --- | --- |
| POST /payments/connect/onboard | Creator | Creates the Stripe account and onboarding link; stores `stripe_account_id` |
| CRUD /tiers | Creator (public read) | Price, currency, benefits, billing cycle; a price change creates a new Stripe price |
| POST /subscriptions/checkout, DELETE /subscriptions/:id | Verified user | Start or cancel a membership |
| POST /tips/checkout | Verified user | One-off tip with optional message |
| Commission routes | Client and creator | Request, accept, progress, deliver, complete, cancel |
| POST /payments/webhook | Stripe | Signature checked, each event handled once |

**Rules**

- The server computes every amount from the database; amounts from the client are ignored.
- Platform fee is 6 percent (`PLATFORM_FEE_PERCENT`), calculated in minor units and stored in `platform_fee`. Test cases: 1000 cents gives 60, 999 gives 60, 1 gives 0. Zero-decimal currencies such as JPY must be handled.
- No self-subscription or self-tipping. The creator must have completed Stripe onboarding.
- Payment status changes only from webhooks, never from a redirect URL.
- Commission transitions allowed: requested to accepted or rejected; accepted to in\_progress or cancelled; in\_progress to delivered; delivered to completed. Anything else returns 409.

**Validation checks (Stripe test mode with `stripe listen`)**

- Same event delivered twice creates one record; bad signature returns 400.
- Cancel keeps access until the period ends; failed payment moves status to past\_due.
- Price edit leaves existing subscribers on the old price.
- Tier deletion with active subscribers follows decision 3.

### 4.4 Social feed (M5, FR5)

**Tables:** `feed_posts`, `comments`, `likes`, `follows`, `shares`, `feed_suggestions`.

| Endpoint | Access | Behaviour |
| --- | --- | --- |
| CRUD /posts | Verified user (owner for edit and delete) | Text, optional media key (kind post), optional link to own content or artwork |
| GET /feed | Signed in | Posts from followed users, newest first, stable order (created\_at then id) |
| POST/GET/DELETE /comments | Verified user | Targets post, artwork, content or chapter; one reply level through parent\_id |
| PUT/DELETE /likes | Verified user | One like per user and target |
| PUT/DELETE /follows/:userId | Verified user | Cannot follow self |
| POST /posts/:id/share | Verified user | Creates a share with optional comment |
| POST /posts/:id/translate | Signed in | Uses `services/translate`; result sanitized |

**Rules:** follows, likes, comments and shares notify the owner (never the actor); comments and likes on a deleted target are cleaned up through a listener because the target link has no foreign key; ads from `ad_posts` are injected by their `frequency` value.

**Validation checks**

- Double like returns 409 or is idempotent (one documented behaviour); self-follow returns 400.
- Timeline has no duplicates or gaps across pages.
- Translating to Malay returns 422 LANG\_UNSUPPORTED and the UI shows a friendly message; repeated translation is served from cache.
- Deleting a post removes its comments and likes.

### 4.5 Forum (M6, FR5)

**Tables:** `forum_categories`, `forum_threads`, `forum_replies`; tags type forum\_thread.

| Endpoint | Access | Behaviour |
| --- | --- | --- |
| CRUD /forum/categories | Admin (public read) | Unique category name |
| CRUD /forum/threads | Verified user (owner for edit and delete) | Title up to 255, body sanitized rich, category must exist |
| CRUD /forum/threads/:id/replies | Verified user (owner) | Chronological, paginated |
| GET /forum/threads | Public | Filter by category, tag, text search; sort by newest or latest reply |

**Validation checks:** moderators can delete any thread or reply; deleting a thread cascades replies; script tags are stripped from bodies; Japanese search works; thread owner receives a notification on a new reply.

### 4.6 Reports (M7, FR6)

**Table:** `reports` with category, reviewer, resolution note and resolved time.

| Endpoint | Access | Behaviour |
| --- | --- | --- |
| POST /reports | Verified user | Category inappropriate, cyberbullying, copyright or other; target must exist; reason up to 2,000 characters |
| GET /reports, GET /reports/:id | Moderator, admin | Filter by status, category, target type |
| PATCH /reports/:id | Moderator, admin | Status moves open, reviewing, then resolved or dismissed; records reviewer and time |
| POST /reports/:id/action | Moderator, admin | Takedown (target status removed), warning, or account suspension |

**Rules:** each target type has a resolver supplied by its module (`exists` and `takedown`); an open report from the same reporter on the same target returns 409; users cannot report their own content; every status change and action is audited; reporter and content owner are notified.

**Validation checks:** a normal user cannot read the queue (403); a takedown hides the content everywhere (feed, search, direct URL); copyright reports are identifiable in the queue; invalid transitions return 409.

### 4.7 Administration and advertisements (M8, FR6)

**Tables:** `users`, `ad_posts`, `audit_logs`.

| Endpoint | Access | Behaviour |
| --- | --- | --- |
| GET /admin/users, GET /admin/users/:id | Admin, moderator | Search and filter by role and status |
| PATCH /admin/users/:id/role | Admin | Cannot change own role or remove the last admin |
| POST /admin/users/:id/suspend, /ban, /unban | See decision 9 | Sets `account_status`, revokes all sessions, clears the guard cache |
| CRUD /admin/ads | Admin | Valid dates (end after start), media key kind ad, status draft, active, paused, ended |
| GET /ads/active | Public | Only active ads inside their date range |
| GET /admin/audit-log | Admin | Filter by actor, action, target |
| GET /admin/analytics | Admin | Aggregate counts, cached |

**Validation checks:** a banned user's access token is refused within 60 seconds (guard cache) and the refresh token is dead immediately; every admin action appears in the audit log with actor and request id; role changes take effect at the next token refresh or sooner if sessions are revoked.

### 4.8 Chat (real time)

**Table:** `personal_messages`. Socket handlers register through `sockets.registerHandler`.

| Interface | Behaviour |
| --- | --- |
| GET /chat/conversations, GET /chat/messages?with=:userId | History with cursor pagination |
| Socket message:send | Validates, saves first, then emits message:new to the receiver room and acknowledges with the saved id |

**Rules:** message up to 2,000 characters, sanitized and moderated; no messaging self or non-active accounts; per-socket rate limit (for example 20 messages per 10 seconds); offline receivers get a notification row; after reconnect the client fetches messages newer than its last id.

**Validation checks:** peer-to-peer delivery stays within 1,500 ms at the 95th percentile (timestamp in payload, two clients); two backend replicas still deliver messages (Redis adapter); a banned sender is rejected; a message is never emitted before it is stored.

## 5. Non-functional validation

| Requirement | Target | How to measure | Pass criterion |
| --- | --- | --- | --- |
| Response time | Under 10 ms in optimal conditions | `Server-Timing` header; autocannon or k6 against cached and simple indexed reads | p50 under 10 ms with warm cache, local network, up to 100 concurrent (confirm wording, decision 6) |
| Media throughput | Many simultaneous readers | k6 against media URLs | Media served by storage or CDN, never by Express; no error rise at target load |
| Messaging latency | At most 1,500 ms peer to peer | Two-client timing test (4.8) | p95 within target |
| Encryption | Client to server traffic protected | HTTPS through Caddy, `curl -I`, cookie flags in production | Secure, httpOnly, SameSite on cookies; helmet headers present |
| Role-based access | Correct access to critical functions | Generated role-by-endpoint table | Every cell returns the expected status |
| Data retention | Region-based, minimal leak footprint | Delete a test account, shorten the window in dev | Login blocked; data erased or account anonymized when records must stay |
| Responsive UI | Usable on phones | Check at 360, 768 and 1280 px | No horizontal scroll, controls reachable |
| Localization | Four languages | Switch language on every page | No missing keys, backend messages translated |
| Skippable tutorial | Never blocks use | Skip, reload, sign in on another device | Flag persists |
| Uptime | Above 95 percent | `/health` monitor, restart policy | Container restarts on crash; monitor shows no unexplained gaps |
| Database recovery | Redundancy and restore | Backup and restore drill | Restore time recorded and acceptable |
| Rolling updates | No dropped clients | Restart during active requests and sockets | In-flight requests finish; sockets reconnect |
| Error logging | Standard format | Trigger errors | Every error is one JSON line with request id |
| Documentation | Complete | Compare registered routes with route files | Counts match; ERD current |
| Loose coupling | Modules independent | Remove a module's mount line and boot | App starts and other modules work |

## 6. Tooling and evidence

- **Tester smoke suite** at `/dev` (development only): add checks per module; all must pass or be skipped with a stated reason.
- **Jest and supertest:** `npm test`; validation and auth tests must not need a database.
- **Manual tools:** Stripe CLI for webhooks, two browser sessions for chat and notifications, autocannon or k6 for load, `EXPLAIN` for query plans.
- **Evidence to attach to each sign-off:** smoke suite output, jest summary, migration log, sample requests and responses, query plans.

## 7. Open decisions that block validation

| # | Decision | Affects | Default if undecided |
| --- | --- | --- | --- |
| 1 | Does publishing require the creator role? | Artwork, reader, payments | Any verified user for artwork; creator role for content, tiers, items and commissions |
| 2 | Subscription rule for locked content | Reader | Active subscription to a tier of the same creator with price at or above the gate tier |
| 3 | Deleting a tier that has active subscribers | Payments | Block with 409; allow archiving instead |
| 4 | Who sets the mature flag | Artwork, reader | Creator sets it; moderators can override |
| 5 | Malay translation | Feed, forum | Show translation unavailable; evaluate another provider |
| 6 | Meaning of the 10 ms target | All | p50 for cached or simple reads |
| 7 | Retention period per region | Users, retention job | 30 days placeholder |
| 8 | Chat read receipts and user blocking | Chat | Out of scope for version 1 |
| 9 | Which roles may suspend or ban | Admin | Moderator suspends; only admin bans or changes roles |

## 8. Sign-off sheet

| Module | Reviewer | Date | Section 2 | Section 3 | Module spec | Smoke suite | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Artwork |  |  |  |  |  |  |  |
| Reader |  |  |  |  |  |  |  |
| Payments |  |  |  |  |  |  |  |
| Feed |  |  |  |  |  |  |  |
| Forum |  |  |  |  |  |  |  |
| Reports |  |  |  |  |  |  |  |
| Admin and ads |  |  |  |  |  |  |  |
| Chat |  |  |  |  |  |  |  |
