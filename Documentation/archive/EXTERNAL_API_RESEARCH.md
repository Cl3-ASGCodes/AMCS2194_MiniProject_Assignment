# External API Integration Research

Checked: 2026-11-23

Scope: account requirements, free-tier availability, capability, and current repo integration state for external services. This is research documentation; it does not change the application contract. Pricing and free-tier limits can change, so re-check the provider page before committing to a service.

## 1. Summary

| Integration | Current repo status | Account/key required | Free tier | Capability and limits |
|---|---|---|---|---|
| **Stripe** | Helper service exists, but real checkout is **not wired** into subscription/tip routes or the frontend. Phase C still uses mock `payments.charge`. | Stripe account, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, frontend public key, Connect onboarding for creators. | Test mode free; no monthly/setup fee. Malaysia live pricing seen: **3% + RM1.00** per successful domestic card/bank transaction, **+1%** international cards, **+2%** currency conversion. | Connect Express accounts, subscriptions, one-off tips, webhooks, 6% platform fee. Still missing checkout creation, frontend Stripe Elements, webhook listeners, refund/dispute handling. Highest-priority gap. |
| **SMTP email** | Integrated via Nodemailer. Verification/reset mail is queued through BullMQ. Dev uses Mailpit. | Production SMTP account; `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`. | Mailpit free locally. Resend: **3,000 emails/month, 100/day**, 3 domains. SES: SES-specific free tier no longer offered to new accounts as of Jul 2026; new AWS accounts get up to **$200 credits for 6 months**. | Auth verification, password reset, notification emails. Resend is simplest for small volume; SES is cheaper at scale but needs AWS setup. |
| **S3-compatible storage** | Integrated and required by env. Dev uses local RustFS. | Hosted provider account/credentials and bucket. | Cloudflare R2: **10 GB-month**, **1M Class A** and **10M Class B** operations/month, free egress. Local RustFS is free. | Presigned uploads/downloads, media key storage, optional `MEDIA_BASE_URL` CDN. R2 is the clearest free hosted option. |
| **DeepL** | Integrated and key-gated. | DeepL account + `DEEPL_API_KEY`. | Legacy DeepL API Free keys: **500,000 characters/month**. New accounts: Developer plan gives **1,000,000 characters total** (not monthly); the old Free plan is no longer purchasable. | Text translation. Code supports `en`, `zh`, `ja`, `id`; Malay is unsupported and returns `422`. `:fx` keys use `api-free.deepl.com`; other keys use `api.deepl.com`. |
| **Firebase Cloud Messaging** | Helper exists, but no device-token table and no callers. | Firebase project + service-account JSON in `FIREBASE_SERVICE_ACCOUNT_JSON`. | Free on Spark and Blaze; no per-message charge. | Push delivery to mobile/web. 4,096-byte payload, HTTP v1 quota around 600,000 quota tokens/min. Backend must store tokens and decide targeting. Optional. |
| **Image moderation** | **Not integrated.** `checkImage` is a no-op; `IMAGE_MODERATION_PROVIDER` is documented but not parsed. | Provider account if enabled. | Google Cloud Vision SafeSearch: first **1,000 units/month** free, then about $1.50/1,000. Sightengine: **2,000 operations/month, max 500/day**, free forever. AWS Rekognition: page lists **1,000 images/month per API group for 12 months**, subject to newer AWS credit rules. | NSFW/graphic-content detection. Needs provider choice, thresholds, API wiring, and failed-provider behavior. Optional. |
| **FX rates** | Integrated via `FX_API_URL`; no account needed for the default endpoint. | None for default endpoint or Frankfurter. OXR free plan requires an app ID and is USD-base only. | Default `open.er-api.com` endpoint and Frankfurter are free/no-key. OXR has a limited free tier. | Exchange-rate conversion with 12-hour Redis cache and stale fallback. `FX_PROVIDER` and `OXR_APP_ID` exist in env examples/compose but are ignored by `backend/src/config/env.js`. |
| **GeoIP** | Offline via `geoip-lite`. | None. | Free package/database. | Country hint only; returns `null` for private/local IPs. No account pending. |
| **Redis** | Self-hosted in dev compose. | None if self-hosted; account only if switching to a managed provider. | Local Docker is free. | Cache, rate limits, BullMQ, Socket.io adapter. Not an external API in the current setup. |

## 2. Current repo state

### 2.1 Payments: Stripe helper exists, real path does not

- `backend/src/services/stripe.js:6` throws `503 PAYMENTS_UNAVAILABLE` when `STRIPE_SECRET_KEY` is missing.
- `backend/src/services/stripe.js:15-45` implements Connect Express account creation, account links, tier prices, subscription checkout, tip checkout, webhook signature verification, and fee calculation.
- `backend/src/modules/payments/webhook.js:12-23` verifies raw Stripe webhook bodies and re-emits `stripe.<event.type>`; it is mounted at `/api/v1/payments/webhook` in `backend/src/app.js:26`.
- No listeners exist for `stripe.*` events; `backend/src/listeners.js:7-14` only wires user lifecycle events.
- `backend/src/modules/subscriptions/subscriptions.service.js:26-33` still calls `payments.charge`, which is the mock implementation in `backend/src/services/payments.js:51-62`.
- `@stripe/stripe-js` and `@stripe/react-stripe-js` are installed in `frontend/package.json:8-9`, but there are no frontend Stripe imports or checkout components.
- `REACT_APP_STRIPE_PUBLIC_KEY` is passed as a Docker build arg in `frontend/Dockerfile:17-19`, but the frontend does not use it yet.

**Pending work:** creator Connect onboarding endpoint, subscription/tip checkout session endpoints, frontend checkout redirect/embedded UI, webhook listeners for checkout completion and subscription lifecycle, refund/dispute handling, and reconciliation with database rows.

### 2.2 Email: integrated, needs production credentials

- `backend/src/services/mail.js:5-8` creates a Nodemailer transport from `SMTP_*`.
- `backend/src/services/mail.js:30-38` renders templates and queues sends through BullMQ.
- `backend/src/modules/auth/auth.service.js:26-30` queues verification/reset email without failing the request when mail is unavailable.
- `backend/src/services/notify.js:12-18` optionally queues notification email.
- Dev compose provides Mailpit; no external account is needed locally.

**Pending work:** choose a production provider, set SMTP credentials and `MAIL_FROM`, verify the sending domain, and confirm queue/worker delivery.

### 2.3 Storage: integrated, needs production credentials

- `backend/src/services/storage.js:5-25` signs uploads/downloads against `S3_PUBLIC_ENDPOINT` and resolves media keys to CDN URLs or 1-hour presigned GET URLs.
- `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, and `S3_SECRET_KEY` are required by `backend/src/config/env.js:39-45`.
- Dev compose provides RustFS; production needs AWS S3, Cloudflare R2, or another S3-compatible service.

**Pending work:** choose provider, create bucket, set public endpoint/CDN, and verify browser-facing presigned URLs.

### 2.4 Translation: integrated, needs key

- `backend/src/services/translate.js:8` maps platform locales to DeepL targets. Malay is deliberately unsupported.
- `backend/src/services/translate.js:14` throws `503 TRANSLATION_UNAVAILABLE` when no key is configured.
- `backend/src/services/translate.js:23-27` selects the free or paid DeepL host from the key suffix and calls `/v2/translate`.
- Results are cached for 30 days.

**Pending work:** obtain a key and decide whether the project needs a paid DeepL plan. If Malay translation is required, a different provider or fallback strategy is needed.

### 2.5 Push notifications: helper only

- `backend/src/services/push.js:5-11` lazily initializes `firebase-admin` from service-account JSON.
- `backend/src/services/push.js:13-24` can send multicast notifications and return invalid tokens.
- `backend/src/services/notify.js:19-20` explicitly notes that the device-token table is not built.
- No code calls `push.send`.

**Pending work:** device-token schema/API, token registration/removal, user-to-token lookup, call sites in `notify`, and client FCM setup. Optional unless mobile push is in scope.

### 2.6 Image moderation: not implemented

- `backend/src/services/moderation.js:4-14` uses a local text blocklist and returns `provider: 'none', skipped: true` for images.
- `.env.example:50`, `docker-compose.dev.yml:45`, and `docker-compose.prod.yml:50` mention `IMAGE_MODERATION_PROVIDER`, but `backend/src/config/env.js` does not parse it.
- `Documentation/STACK.md:86` lists AWS Rekognition, Google Cloud Vision SafeSearch, or Sightengine as intended options.

**Pending work:** choose provider, add env parsing, implement adapter with the existing `{ flagged, reasons, provider }` shape, add thresholds, and call it from upload/marketplace flows. Optional unless automatic image review is required.

### 2.7 FX: already usable without an account

- `backend/src/config/env.js:58` defaults `FX_API_URL` to `https://open.er-api.com/v6/latest/USD`.
- `backend/src/services/fx.js:8-15` fetches rates, caches for 12 hours, and stores a stale copy.
- `backend/src/services/fx.js:18-27` falls back to stale rates before throwing `503 FX_UNAVAILABLE`.
- `FX_PROVIDER` and `OXR_APP_ID` are passed by compose and documented in `.env.example`, but ignored by the backend.

**Pending work:** either leave the default free endpoint, or set `FX_API_URL` explicitly to the chosen provider. If OXR is desired, add env parsing and an adapter for its response format.

## 3. Env/config drift found

- Parsed and usable:
  - `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `PLATFORM_FEE_PERCENT`
  - `DEEPL_API_KEY`
  - `FIREBASE_SERVICE_ACCOUNT_JSON`
  - `FX_API_URL`
  - `MODERATION_BLOCKLIST`
  - SMTP, S3, MySQL, Redis, JWT settings
- Aliases supported:
  - `STRIPE_PLATFORM_FEE_PERCENT` → `PLATFORM_FEE_PERCENT` (`backend/src/config/env.js:15`)
  - `FCM_SERVICE_ACCOUNT_JSON` → `FIREBASE_SERVICE_ACCOUNT_JSON` (`backend/src/config/env.js:16`)
- Documented/passed but **not parsed** by the backend:
  - `FX_PROVIDER`
  - `OXR_APP_ID`
  - `IMAGE_MODERATION_PROVIDER`
  - `ACME_EMAIL`
  - `REACT_APP_STRIPE_PUBLIC_KEY`
- `ACME_EMAIL` is used only by Caddy in `caddy/Caddyfile:2`; it is not an application API key.
- Optional integrations intentionally fail only when used without configuration, via clear `503` errors.

## 4. Recommended implementation order

1. **Stripe payment path** — required if real subscriptions/tips are in scope. This is the only core Phase C feature still using a mock provider.
2. **Production SMTP and S3/R2 credentials** — mostly configuration and verification, not new code.
3. **DeepL key** — low effort; confirm whether Malay must be supported.
4. **FX provider alignment** — low effort; decide whether to keep the default no-key endpoint or fix the ignored `FX_PROVIDER`/`OXR_APP_ID` settings.
5. **FCM** — medium effort because token storage and client setup are missing.
6. **Image moderation** — medium effort and optional; choose one provider and keep the adapter provider-neutral.

## 5. Free-tier caveats

- Free tiers are suitable for development/demo and early production, not guaranteed long-term cost coverage.
- Test-mode Stripe transactions do not move real money.
- New DeepL accounts no longer get the old recurring Free plan; the current Developer allowance is one-time.
- New SES accounts no longer get the old SES-specific 3,000 messages/month offer; AWS credits expire.
- R2 has the clearest ongoing hosted-storage free allowance among the checked providers.
- Image-moderation free allowances differ by provider and often have daily rate limits or 12-month expiry.
- Verify current provider terms before making a final architecture decision.

## 6. Sources checked

- Stripe Malaysia pricing: https://stripe.com/en-my/pricing
- Resend pricing: https://resend.com/pricing
- Amazon SES pricing changes: https://aws.amazon.com/blogs/messaging-and-targeting/introducing-amazon-simple-email-service-ses-pricing-plans/
- Amazon SES pricing: https://aws.amazon.com/ses/pricing/
- Firebase pricing: https://firebase.google.com/pricing
- Google Cloud Vision pricing: https://cloud.google.com/vision/pricing
- Amazon Rekognition pricing: https://aws.amazon.com/rekognition/pricing/
- Sightengine pricing: https://sightengine.com/pricing
- Default FX endpoint used by the repo: https://open.er-api.com/v6/latest/USD
