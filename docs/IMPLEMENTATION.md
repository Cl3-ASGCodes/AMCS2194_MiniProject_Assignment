# ACG Platform — Implementation

## Architecture

```
Browser (React SPA)
  └─ HTTPS ─► Caddy (prod) ─► frontend static build
             └─ /api/v1 ─► Express API ─► MySQL 8 (Sequelize)
                                      ├─► Redis (cache, rate limit, Socket.io adapter, BullMQ)
                                      ├─► S3-compatible storage (RustFS dev / S3-R2 prod)
                                      ├─► SMTP (Mailpit dev)
                                      └─► Stripe (Connect/Billing/webhooks)
Worker process (BullMQ): mail, retention sweep, FX refresh
```

- API base path: `/api/v1` (frontend dev proxy → `backend:5000` in Docker).
- Health: `GET /health` on the backend → `{ ok: true, uptime }`.
- OpenAPI document: `GET /api/v1/docs.json` (generated from route schemas).

## Tech stack

| Layer | Key libraries (see `package.json` for versions) |
|---|---|
| Backend | express, sequelize + mysql2, umzug (migrations), zod, jsonwebtoken + bcrypt + scrypt password util, ioredis, bullmq, socket.io + redis adapter, @aws-sdk/s3 + presigner, multer/multer-s3, sharp, sanitize-html, nodemailer, stripe, geoip-lite, i18next (server), helmet, express-rate-limit, winston/morgan, bad-words |
| Frontend | react 18 + react-router-dom 6, axios + @tanstack/react-query, react-hook-form + zod, i18next/react-i18next (en, ms, zh, ja), socket.io-client, @stripe/stripe-js, swiper, react-pageflip, @tiptap (forum editor), chart.js, dayjs, dompurify |
| Infra (dev) | MySQL 8, Redis 7, RustFS (S3), Mailpit, Stripe CLI (`--profile stripe`) |
| Infra (prod) | Caddy (TLS), app images for frontend/api/worker, MySQL, Redis with persisted volumes |

Tailwind is installed but unused — styling is plain CSS in `frontend/src/styles/`
(tokens, shell, app, commerce, community, discovery, operations, components).

## Backend modules (`backend/src/modules/`)

Each module owns `<name>.routes.js` (mounted in `src/routes.js` under
`/api/v1`), `<name>.controller.js`, `<name>.service.js`, `<name>.schema.js`
(Zod), and where needed `<name>.serializer.js`.

| Module | Route prefix | Responsibility |
|---|---|---|
| auth | `/auth` | Register/login/refresh, email verification, password reset |
| users, roles | `/users`, `/users/me/skin` | Profiles, settings, landing-page preference, age-access (`GET /users/me/age-access`), role grants (`Role`/`UserRole`) |
| access | `/creators` | Creator access gating helpers |
| content | `/contents` | Library list (with tags), TOC, chapter reading; serializer exposes `coverUrl`, `tags`, `chapterCount`, creator |
| artworks | `/artworks` | Gallery CRUD, creator filtering |
| tiers, subscriptions | `/tiers`, `/subscriptions` | Subscription tiers and user subscriptions/access |
| items, purchases | `/items`, `/purchases` | Marketplace items, purchase history |
| payments | `/payments` | Stripe checkout/webhooks, platform fee |
| tips, skins, ads | `/tips`, `/skins`, `/ads` | Creator tips, purchasable skins, ad serving/management |
| creator | `/creator/dashboard` | Creator dashboard aggregates |
| posts, feed, engagement | `/posts`, `/feed`, `/` (likes/comments/shares/follows) | Microblog feed and social graph |
| forum | `/forum` | Categories, threads, replies, moderation of threads |
| messages | `/messages` | DMs (HTTP + Socket.io), **persisted** blocks (`user_blocks`), message requests (`message_requests`), per-user state (`/:userId/block`, `/:userId/request`, `/:userId/state`); inbox lists only partners with ≥1 message |
| notifications | `/notifications` | In-app notifications, device tokens |
| reports, moderation | `/reports`, `/moderation` | Report workflow + moderator queue, evidence, legal cases |
| uploads | `/uploads` | Media upload (mutler-s3 → object storage) |
| admin | `/admin` | Dashboard metrics, user/role admin |
| devtools | `/dev` (non-production only) | Tester page/API + DB-reset helpers; **throws on load in production** and is not mounted when `NODE_ENV=production` |

Worker (`backend/src/worker.js`): BullMQ processors `mail`, `retention`
(daily sweep), `fx` (periodic FX refresh). Listeners (purge hooks) load in both
API and worker processes.

## Data model (`backend/src/db/models/`)

Sequelize models (snake_case tables via `modelBase`), grouped:

- **Identity**: `User` (default scope excludes `passwordHash`; `role` enum is
  only `user|admin` — finer roles live in `Role` + `UserRole` grants),
  `Role`, `UserRole`, `RefreshToken`, `EmailVerification`, `PasswordReset`.
- **Catalogue**: `Content`, `Chapter`, `ChapterPage`, `Artwork`,
  `SubscriptionTier`, `MarketplaceItem`, `Purchase`, `UserSubscription`,
  `Tip`, `AdPost`/`AdEvent`/`AdEventDaily`.
- **Community**: `FeedPost`, `Follow`, `Like`, `Comment`, `Share`,
  `ForumCategory`, `ForumThread`, `ForumReply`, `FeedSuggestion`.
- **Messaging**: `PersonalMessage`, `UserBlock`, `MessageRequest`.
- **Safety/admin**: `Report`, `ModerationEvidence`, `ModerationViolation`,
  `ModerationLegalCase(+Item)`, `Notification`, `DeviceToken`, `AuditLog`,
  `RequestMetricMinute`, `RequestErrorLog`.
- **Taxonomy**: `Tag`, `Tagging` (polymorphic: `taggableType='content'` for
  library items).

Database changes are Umzug SQL migrations in `backend/src/db/migrations/`
(plus `base-schema.sql`/`schema.sql` baselines). Passwords are hashed with
scrypt via `backend/src/utils/password.js` (`hash()`/`verify()`, ≥8 chars).

### Notable implementation decisions

- **Library tags**: `content.service.js#attachTags()` loads polymorphic
  taggings in **one query per page** and the serializer exposes `tags[]`;
  cards render up to 3 chips (+N) and link to `/contents/:contentId`.
- **Messaging persistence**: blocks/requests are real tables
  (`20261209000000-message-blocks-requests.js` migration) so history, gating,
  and `reportedByMe` survive restarts; send is gated on block/request state.
- **Roles**: JWT carries coarse `user|admin`; effective roles are resolved
  from active `UserRole` grants (`creator`, `moderator`, `post_moderator`,
  `forum_moderator`, `forum_owner`, …). Frontend mirrors this in
  `auth/AuthContext.js` (`ROLE_NAMES`, `MODERATION_ROLES`).
- **Object storage**: `storage.urlFor(key)` passes through `http(s)` URLs,
  joins `MEDIA_BASE_URL`, or presigns S3 keys (1h). Dev seed data uses
  `picsum.photos` URLs, which pass through unchanged.
- **Responsive shell**: one nav source (`config/navigation.js#buildNavGroups`)
  feeds the PC rail, tablet icon rail, phone bottom bar + Menu sheet
  (`MobileNavSheet`), and the command sheet — guaranteeing destination parity.
  Breakpoints: rail collapses ≤1099px, bottom nav ≤767px, compact chrome for
  short landscape (`max-height:500px`), full-screen dialogs/reader on phones.
- **Adaptive pagination**: `useResponsivePageSize` derives page size from
  viewport × card size; marketplace reserves the filter rail width above
  900px (`shellReserve`), page size exported for tests.
- **i18n**: resources in `frontend/src/i18n/` (en/ms/zh/ja), language persisted
  in `localStorage(acg_lang)`, fallback `en`; server detects language via
  i18next-http-middleware + GeoIP hint.
- **Payments**: Stripe Connect/Billing; `STRIPE_PLATFORM_FEE_PERCENT` applies
  the platform cut; webhooks at `/api/v1/payments/webhook` are the source of
  truth for purchase/subscription state.

### Module ownership note

The original assignment split (formerly `README_MY_PARTS.txt`): **Module 1**
user profile & multi-ethnic localization (incl. landing-page preference —
applied once per session, cleared on logout — and `GET /users/me/age-access`
with country minimum-age logic) and **Module 7** reporting system, plus
customisable landing pages. The `ageGate`/`requireMatureAccess()` middleware is
available for future mature-content routes; currently no mature reader routes
are mounted for it to guard.

## Frontend structure (`frontend/src/`)

| Area | Contents |
|---|---|
| `features/` | `home`, `auth` (login/register/verify/reset), `content` (Library, `ContentDetailPage`, `ReaderOverlay`, `ReaderPage`), `artworks`, `marketplace` (tiers/items/checkout/purchases/skins), `feed`, `forum`, `messages`, `notifications`, `profile` (incl. settings), `reports`, `moderation`, `creator`, `admin`, `ads`, `misc` (404/unauthorized) |
| `components/` | `Layout`, `ShellRail`, `ShellBottomNav`, `MobileNavSheet`, `CommandSheet` (Ctrl+K), `DiscoveryShelves`, `Pagination`, `ui/` primitives (cards, tables, dialogs, badges), `Icon` (inline SVG set) |
| `config/navigation.js` | `buildNavGroups` (rail/sheet/command) + `buildMobileNav` (4 primaries) |
| `hooks/` | `useResponsivePageSize`, `useAsyncSections`, `useDebouncedValue`, … |
| `api/` | axios client + per-module endpoints (`api/modules.js`) |
| `styles/` | Plain CSS: `tokens`, `foundation`, `shell`, `app`, `commerce`, `community`, `discovery`, `operations`, `components` |

Routes are declared in `App.js`; guards: `ProtectedRoute` (signed-in),
`RoleRoute` (roles + optional `requireVerified`). The reader overlay is mounted
in-place (AJAX, no route change) from both Library detail and chapter lists.

## Security & production behaviour

- `helmet`, CORS restricted by `CORS_ORIGIN`, Zod-validated requests,
  rate limiting, `sanitize-html` on rich text.
- `NODE_ENV=production`: devtools module refuses to load and its routes/page
  are not mounted; the login-page dev role switcher was removed entirely
  (seeded demo accounts replace it); frontend `debugToolsEnabled()` is false
  in production builds, hiding debug nav/badges.
- Secrets come only from environment variables (see Construction).

## Known limitations

- No end-to-end/browser test suite; responsive behaviour is covered by unit
  tests for hooks/components plus manual viewport checks (see Testing Results).
- Live Stripe payouts/KYC depend on Stripe Connect country support.
- Image moderation (`IMAGE_MODERATION_PROVIDER`) and DeepL/FCM integrations are
  configuration-gated and inert until keys are provided.
- Legacy planning documents under `Documentation/archive/` describe earlier
  iterations and may disagree with this document — this file is canonical.
