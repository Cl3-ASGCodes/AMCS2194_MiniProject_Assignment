# ACG Platform

A creator platform for comics, serialized novels, artwork, subscriptions, and
marketplace sales — with community feed/forum, direct messaging, reporting and
moderation, tips, skins, and ads. Built with React (frontend), Node.js/Express
(backend), MySQL, Redis, and S3-compatible object storage.

## Documentation

| Document | Contents |
|---|---|
| [User Manual](docs/USER_MANUAL.md) | How to use the site: accounts, reading, marketplace, community, messages, creator and admin tools, phone/tablet navigation. |
| [Implementation](docs/IMPLEMENTATION.md) | How it is built: architecture, backend modules, data model, frontend routes, key design decisions. |
| [Construction](docs/CONSTRUCTION.md) | How to build and run it: prerequisites, environment, Docker dev stack, seeding (incl. demo accounts), production deployment. |
| [Testing Results](docs/TESTING_RESULTS.md) | Test commands and the results for this build (frontend, backend unit/DB, lint, production build). |

Older planning/handoff notes are retained for history under
[`Documentation/archive/`](Documentation/archive/README.md); they are superseded
by the four documents above. Contributor/agent working rules live in
[AGENT_GUIDELINE.md](AGENT_GUIDELINE.md), and the original UX prototype in
[`ACG Hub — UX Prototype.html`](ACG%20Hub%20%E2%80%94%20UX%20Prototype.html).

## Quick start (development)

Requires Docker (see [Construction](docs/CONSTRUCTION.md) for Windows/WSL2 setup).

```bash
cp .env.example .env        # fill in the required values
docker compose -f docker-compose.dev.yml up --build
```

Then open:

| Service | URL |
|---|---|
| Frontend | http://localhost:3000 |
| Backend API | http://localhost:5000 (`GET /health` returns `{ "ok": true }`) |
| Mailpit (dev email) | http://localhost:8025 |
| RustFS console (dev object storage) | http://localhost:9001 |

Seed the demo accounts and sample content (idempotent, safe to re-run):

```bash
docker compose -f docker-compose.dev.yml run --rm --no-deps \
  -e NODE_ENV=development backend npm run db:seed
```

Default demo password for every account: `Demo1234!` (override with
`DEMO_PASSWORD`). See the account table in
[Construction](docs/CONSTRUCTION.md#demo-accounts).

## Tech stack at a glance

| Layer | Technology |
|---|---|
| Frontend | React 18, react-router-dom 6, axios + React Query, i18next (en/ms/zh/ja), Socket.io client |
| Backend | Node.js, Express 4, Sequelize + MySQL 8, Redis, BullMQ (worker), Socket.io, Zod validation |
| Storage/email | S3-compatible object storage (RustFS in dev, S3/R2 in prod), SMTP (Mailpit in dev) |
| Payments | Stripe (Connect + Billing + webhooks); fees configurable |
| Testing | Jest + Testing Library (frontend), Jest + Supertest (backend), ESLint |

Ports are configurable via `.env` (`FRONTEND_HOST_PORT`, `BACKEND_HOST_PORT`,
`MYSQL_HOST_PORT`, `REDIS_HOST_PORT`, `S3_HOST_PORT`, `MAILPIT_UI_HOST_PORT`).

## Repository layout

```
frontend/                  React SPA (src/features = one folder per module)
backend/                   Express API (src/modules = one folder per module)
  src/db/models/           Sequelize models
  src/db/migrations/       Umzug SQL migrations
  src/db/seeders/          Idempotent seeders (categories, demo users/catalogue/community)
  tests/                   Jest suites (unit + DB-backed integration)
docker-compose.dev.yml     Local dev stack
docker-compose.prod.yml    Production stack (Caddy TLS + frontend + api + worker + MySQL + Redis)
docker-compose.local-prod.yml  Production images + local RustFS (no AWS) for a localhost demo
docs/                      Canonical documentation (start here)
Documentation/archive/     Historical planning/handoff documents (superseded)
scripts/dev.sh             Dev-stack helper (up/down/logs/health/reset/…)
caddy/                     Production reverse-proxy config
```

## Local production-like demo (no AWS)

Run the production images with local MySQL/Redis and RustFS instead of S3:

```bash
docker compose -f docker-compose.prod.yml -f docker-compose.local-prod.yml --env-file .env up -d
```

Frontend: `LOCAL_PUBLIC_ORIGIN` (default http://localhost:3000) · API:
http://localhost:5000 · RustFS console: http://localhost:9001. To upload from a
phone, set `LOCAL_PUBLIC_ORIGIN` to the LAN/Tailscale origin you open and use
that same URL on every device — uploads are proxied same-origin through the
frontend. See [Construction](docs/CONSTRUCTION.md#local-production-like-stack-no-aws)
for migrations, seeding and details.

## Production notes

Production uses `docker-compose.prod.yml` behind Caddy (automatic HTTPS). The
development-only tester API/page under `/dev`, the login-page dev role switcher,
and home-page debug surfaces are **not available in production builds**
(`NODE_ENV=production`). See the full checklist in
[Construction](docs/CONSTRUCTION.md#production-deployment).

### EC2 full stack (this deployment)

The live deployment runs the whole app on one EC2 instance (Caddy on HTTP
:80, no domain/HTTPS in the Learner Lab): SPA at
http://ec2-34-228-175-28.compute-1.amazonaws.com with same-origin `/api` and
`/socket.io`; managed RDS MySQL for data; S3 for media (instance role, no
static keys); backend port 5000 also exposed so the S3-hosted static frontend
keeps working as a fallback. Start it with
`docker compose -f docker-compose.prod.yml -f docker-compose.rds.yml -f docker-compose.ec2.yml --env-file .env up -d`.
Runbook, bucket CORS, and one-off-image transfer (EC2 disk is small) are in
[Construction](docs/CONSTRUCTION.md#ec2-full-stack-deployment).
