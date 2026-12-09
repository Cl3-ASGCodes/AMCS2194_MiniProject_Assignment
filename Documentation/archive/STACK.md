# ACG Platform – Libraries, APIs and Implementation Difficulty

Stack: React + Node.js (Express) + MySQL, with Redis, a BullMQ worker, Socket.io, S3/R2 storage and Stripe.
Legend: ✅ keep · 🆕 new · 🔄 changed · ❌ removed.
Package versions in the `package.json` files were not checked against npm. Run `npm view <pkg> version` before pinning.

> **Planning/background only:** this is a library/difficulty inventory, not as-built truth. Current as-built details are in [PRODUCT_AGENT_HANDOFF.md](./PRODUCT_AGENT_HANDOFF.md); UI state is in [UI_REDESIGN_PLAN.md](./ui-redesign/UI_REDESIGN_PLAN.md).

---

## 1. Verdict

Feasible. Every module can be built with these libraries and nothing needs unusual technology. Most of the risk is volume of work and payments, not the stack. In development almost everything can be tested locally for free (see section 6).

Estimated effort: months, not weeks. A solo developer working full time should plan for roughly half a year or more before everything is solid. The payments module is the likeliest source of surprises.

---

## 2. Global core

### Backend
| Package | Status | Purpose |
|---|---|---|
| `express`, `mysql2`, `cors`, `dotenv` | ✅ | API, MySQL driver, CORS, env config |
| `sequelize` | ✅ | ORM (Prisma option dropped; pick one) |
| `umzug` | 🆕 | Migrations. Never rely on `sequelize.sync()` |
| `helmet` | 🆕 | Security headers |
| `express-rate-limit` + `rate-limit-redis` | 🆕 | Rate limiting; package is installed, but current app limits are process-local (no shared Redis store configured) |
| `ioredis` | ✅ | Redis client: cache, Socket.io adapter, and queues |
| `zod` | 🆕 | Request validation (replaces `express-validator`; pick one) |
| `nodemailer` | 🆕 | Verification and password-reset email (SES, Resend or Postmark as SMTP) |
| `bullmq` | 🆕 | Job queue (also handles scheduled jobs, e.g. FX refresh) |

### Frontend
| Package | Status | Purpose |
|---|---|---|
| `axios`, `@tanstack/react-query` | ✅ | HTTP client plus caching (use both) |
| `react-router-dom`, `tailwindcss`, `lucide-react` | 🆕/legacy | Routing is used; Tailwind is installed but unused (plain CSS); icons are inline SVG despite `lucide-react` being installed |
| `react-hook-form` + `@hookform/resolvers` + `zod` | 🆕 | Forms: upload, checkout, settings |
| `react-dropzone` | 🆕 | Drag-and-drop uploads |
| `react-virtuoso` | 🆕 | Virtualized feeds and chat lists |

---

## 3. By module

### Module 1: User profile and localization (difficulty 2/5)
- Backend: `jsonwebtoken`, `bcrypt` (add refresh-token handling) ✅
- 🔄 `i18next` + `i18next-http-middleware` + `i18next-fs-backend`. This replaces `express-i18next`, which is not a real maintained package.
- 🔄 GeoIP: `geoip-lite` (or `@maxmind/geoip2-node` with GeoLite2), queried locally instead of a live API. Faster, free and offline in dev. A live API (MaxMind web service, ipapi) is optional.
- Frontend: `i18next`, `react-i18next` ✅; 🆕 `i18next-browser-languagedetector`, `i18next-http-backend`
- Caveat: GeoIP returns nothing for `localhost` in dev, so fake the IP via a header. Use GeoIP as a default-language hint only. Age-gating should use a declared date of birth, not IP.

### Module 2: Comic and novel reader (difficulty 4/5)
- Backend: `multer`, `multer-s3`, `sharp` ✅
- 🆕 `bullmq`: run compression, WebP conversion and watermarking in the worker so uploads don't block requests
- 🆕 `@aws-sdk/s3-request-presigner`: signed URLs for paid or protected pages
- 🆕 `sanitize-html`: server-side sanitizing of novel HTML. Client-side sanitizing alone is bypassable.
- Frontend: `swiper` (vertical scroll and swipe) ✅, `react-pageflip` ✅ (DOM-based page-flip, not a canvas engine), 🆕 `react-zoom-pan-pinch`, `dompurify` kept as a second layer
- Hard parts: chapter and page ordering, right-to-left manga, two reading modes, hotlink protection for paid chapters

### Module 3: Artwork portfolio (difficulty 3/5)
- Backend: `@aws-sdk/client-s3` (S3 or Cloudflare R2), `sharp` (thumbnails and EXIF stripping), `bullmq`
- Frontend: 🔄 `yet-another-react-lightbox` (replaces `react-photo-view`; built-in zoom plugins), `react-masonry-css` ✅, 🆕 `blurhash` (loading placeholders)
- Hard parts: multiple thumbnail sizes, infinite-scroll masonry, tags and search

### Module 4: Subscriptions and marketplace (difficulty 5/5)
- Backend: `stripe` ✅. Use Stripe Connect (Express accounts) with Billing for subscriptions and `application_fee_percent` / `application_fee_amount` for the 6% cut.
- ❌ `paypal-rest-sdk` (deprecated and archived). Optional later: PayPal's current server SDK or direct REST calls.
- ❌ `razorpay` (mainly India). Add only if you target India.
- Frontend: `@stripe/stripe-js`, `@stripe/react-stripe-js` ✅
- APIs: Stripe Connect, Stripe webhooks
- Dev tooling: Stripe CLI (`stripe listen`), included in the dev compose via `--profile stripe`
- Hard parts: creator onboarding, webhooks, refunds, disputes, multi-currency. Live payouts add KYC, tax and country limits, so check which countries Stripe Connect supports for you and your creators.

### Module 5: Microblog and feed (difficulty 3/5)
- Backend: validation via `zod`; 🔄 translation via `deepl-node` (or `@google-cloud/translate`). Cache every translation by content hash and target language, or costs grow quickly.
- Frontend: `emoji-picker-react`, `dayjs` ✅, `react-virtuoso` 🆕
- Hard parts: follows, feed generation, likes and notifications. Fine on MySQL at small scale. Ranking and large fan-out get hard later.

### Module 6: Forum (difficulty 3/5)
- Backend: `slugify` ✅, `sanitize-html` 🆕
- Frontend: `@tiptap/react` + `@tiptap/starter-kit` ✅ (`react-quill` dropped as poorly maintained)
- Hard parts: nested replies, pinning and locking, rich-text image embeds

### Module 7: Reporting and moderation (difficulty 2–3/5)
- Backend: `bad-words` ✅. It covers English only, so keep per-language word lists in your database for a multilingual platform.
- 🆕 Image moderation API: AWS Rekognition, Google Cloud Vision SafeSearch or Sightengine (NSFW and graphic content). Enable with `IMAGE_MODERATION_PROVIDER`.
- 🆕 A copyright takedown workflow (a process, not a library)

### Module 8: Admin and analytics (difficulty 3/5)
- Backend: `winston`, `morgan` ✅, 🆕 `winston-daily-rotate-file`, role-based access (roles table plus middleware, custom)
- Frontend: `chart.js` + `react-chartjs-2` ✅ (or `recharts`; pick one)
- Hard parts: audit logs, aggregation queries. Only meaningful after other modules produce data.

---

## 4. Real-time and extras

| Feature | Libraries | Difficulty |
|---|---|---|
| Chat | `socket.io`, `socket.io-client` ✅; 🆕 `@socket.io/redis-adapter` (only with more than one backend replica) | 3–4/5. Socket.io is easy. History, read receipts, presence, blocking and offline delivery are the work. |
| Push notifications | 🆕 `firebase-admin` (FCM/APNs); `expo-server-sdk` if you use Expo | 3/5. Needed for mobile, since sockets disconnect when apps are backgrounded. |
| Currency rates | Frankfurter (free, no key) or Open Exchange Rates (free plan is USD-base only). Cache daily via a BullMQ job. | 1/5 |
| Search | Start with MySQL `FULLTEXT`; consider Meilisearch later | 2/5 |

---

## 5. Mobile (only if you build it)

The backend carries over unchanged. The frontend needs a different approach because React Native has no DOM.

- Recommended: Expo + React Native with `expo-router`, `expo-secure-store`, `@stripe/stripe-react-native`, `lucide-react-native`
- Reusable as-is: `axios`, `@tanstack/react-query`, `socket.io-client`, `i18next`, `react-i18next`, `dayjs`, `zod`
- Web-only (need native replacements): `react-router-dom`, `@tiptap/*`, `chart.js`, `swiper`, `react-masonry-css`, `emoji-picker-react`, `dompurify`
- Alternatives: Capacitor or a PWA wrapper (fastest, weaker native feel), Flutter or native (no frontend code shared)
- Backend changes before mobile: version the API (`/api/v1`), bearer plus refresh tokens, CORS origins for Capacitor webviews, push notifications, presigned S3 uploads, per-user rate limits (carriers share IPs)
- Stripe policy: Apple and Google require their own in-app purchases for digital goods and subscriptions
- Recommended repo shape: a monorepo with `apps/web`, `apps/mobile`, `packages/shared` (API client, types, validation)

---

## 6. Dev and testing tools

| Tool | Status | Use |
|---|---|---|
| `jest`, `supertest`, `@testing-library/react` | 🆕 | Unit, API and component tests |
| `@faker-js/faker` | 🆕 | Seed users, posts and threads |
| `eslint`, `prettier` | 🆕 | Code quality |
| RustFS | 🆕 in dev compose | Local S3 (console: localhost:9001). Replaces MinIO, whose Docker images were removed in Sept 2026. |
| Mailpit | 🆕 in dev compose | Captures email (UI: localhost:8025) |
| Stripe CLI | 🆕 in dev compose (`--profile stripe`) | Forwards test webhooks to `/api/v1/payments/webhook` |

Free local testing: Stripe test mode and PayPal sandbox for payments, GeoLite2 for GeoIP, RustFS for storage, Mailpit for email.

---

## 7. Difficulty summary (1 = easy, 5 = very hard)

| Module / feature | Difficulty | Main risk |
|---|---|---|
| 1. Profiles and localization | 2 | GeoIP in dev; legal age-gating is not an IP problem |
| 2. Comic and novel reader | 4 | Upload pipeline, reader modes, RTL, protected pages |
| 3. Artwork portfolio | 3 | Thumbnails, masonry, tagging and search |
| 4. Subscriptions and marketplace | **5** | Stripe Connect onboarding, fees, webhooks, disputes, KYC |
| 5. Microblog and feed | 3 | Feed generation and ranking at scale |
| 6. Forum | 3 | Nested replies, rich text, moderation tools |
| 7. Reporting and moderation | 2–3 | Multilingual filtering, NSFW images, copyright process |
| 8. Admin and analytics | 3 | Roles, audit logs, aggregations |
| Real-time chat | 3–4 | History, presence, blocking, offline delivery |
| Currency conversion | 1 | Caching and cross-rates |
| Auto-translation | 2 | Cost control through caching |
| Mobile app (optional) | 4 | Rewriting web-only UI, push, store compliance |

### Cross-module risks
1. Build shared foundations first: auth and roles, storage, notifications, moderation. Rewriting them per module is costly.
2. Keep heavy image work off the request path (BullMQ worker).
3. ACG platforms attract adult content: plan NSFW tagging, age-gating, image moderation and a takedown process early.
4. Plan translation tables, CJK fonts, right-to-left layout and `utf8mb4` (already set in the Docker setup).
5. Route all money (tips, subscriptions, paid chapters) through one payments service.

### Suggested build order
1. Auth, roles, i18n and the storage layer
2. Artwork portfolio (exercises uploads without the reader's complexity)
3. Microblog, forum and reporting (shared social features)
4. Comic and novel reader
5. Chat
6. Payments and marketplace
7. Admin analytics

Smaller MVP: ship modules 1, 3, 5 and 7 first, then add the rest.

---

## 8. How this maps to the Docker setup

| Change | Where |
|---|---|
| New and replaced packages | `backend/package.json`, `frontend/package.json` |
| BullMQ worker (same image, different command) | `worker` service in both compose files |
| Redis `noeviction` policy (BullMQ requirement) | `redis` service in both compose files |
| Local S3 and bucket creation | `rustfs`, `rustfs-init` (AWS CLI) in dev compose |
| Email capture | `mailpit` in dev compose |
| Stripe webhook forwarding | `stripe-cli` in dev compose (`--profile stripe`) |
| S3/R2 settings (`S3_*`, replacing `AWS_*`) | both compose files, `.env.example` |
| SMTP, DeepL, FX, FCM and moderation variables | both compose files, `.env.example` |
| Local uploads volume removed in prod | storage is external (S3/R2) |
| Migrations | `npm run migrate` (umzug), command in the prod compose header |

The original zip shipped placeholder starter files (`backend/src/index.js`, `worker.js`, `db/migrate.js`, `frontend/src/index.js`, `public/index.html`) so the stack boots and shows a status page. The delivered build replaces them with the current application; styling uses plain CSS, so no Tailwind config files are required.
