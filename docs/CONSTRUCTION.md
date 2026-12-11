# ACG Platform — Construction (Build & Deployment)

How to run, seed, test, and deploy this project. For usage see
[User Manual](USER_MANUAL.md); for architecture see [Implementation](IMPLEMENTATION.md).

## Prerequisites

- **Docker Engine + Docker Compose v2** (recommended path — everything else
  runs in containers), **Git**.
- On Windows: **WSL2 + Ubuntu** and Docker Desktop with WSL integration.
  Keep the project on the Linux filesystem (`~/…`, not `/mnt/c`) so file
  watching works without polling.
- Node.js 18+ is only needed to run backend/frontend/tests on the host
  (without Docker).

Windows/WSL2 quick check (run inside Ubuntu):

```bash
./scripts/wsl-doctor.sh        # verifies Docker, memory limits, filesystem
docker --version && docker compose version
```

If Docker Desktop eats too much memory, cap it in Docker Desktop →
Settings → Resources (≥4 GB RAM, ≥2 CPUs recommended).

## Environment configuration

Copy the template and fill it in — **never commit `.env`** (it is gitignored):

```bash
cp .env.example .env
```

| Group | Variables | Notes |
|---|---|---|
| Domain/TLS (prod) | `DOMAIN`, `ACME_EMAIL`, `CORS_ORIGIN` | `CORS_ORIGIN` must be the public frontend origin(s). |
| MySQL | `MYSQL_ROOT_PASSWORD`, `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD` | `ALLOW_DB_WIPE` gates destructive resets — leave unset/false unless you intend to wipe. |
| Redis | `REDIS_PASSWORD` | Cache, rate limits, queues, Socket.io adapter. |
| Auth | `JWT_SECRET` | Generate: `openssl rand -hex 48`. Required; use a long random value in prod. |
| Storage | `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_PUBLIC_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Any S3-compatible store (AWS S3, Cloudflare R2). Dev auto-uses RustFS. |
| Email | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Dev auto-uses Mailpit. |
| Stripe | `STRIPE_ENABLED`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PLATFORM_FEE_PERCENT`, `REACT_APP_STRIPE_PUBLIC_KEY` | Leave `STRIPE_ENABLED` off for local dev without keys. |
| Optional | `DEEPL_API_KEY`, `FX_PROVIDER`/`OXR_APP_ID`, `FCM_SERVICE_ACCOUNT_JSON`, `IMAGE_MODERATION_*`, `AGE_GATE_DEFAULT_MIN_AGE`, `RETENTION_DEFAULT_DAYS`, `RATE_LIMIT_REDIS` | Inert until provided. |
| Dev ports/watch | `FRONTEND_HOST_PORT` (3000), `BACKEND_HOST_PORT` (5000), `BACKEND_BIND` (127.0.0.1), `MYSQL_HOST_PORT` (3306), `REDIS_HOST_PORT` (6379), `S3_HOST_PORT` (9000), `S3_CONSOLE_HOST_PORT` (9001), `MAILPIT_UI_HOST_PORT` (8025), `WATCH_POLLING`, `NODEMON_FLAGS` | Defaults in parentheses. Change if a port is already taken. |
| Dev-only | `REACT_APP_ENABLE_DEV_ROLE_SWITCHER` | Legacy flag for the removed dev switcher; no effect in production builds. |

## Development stack

```bash
docker compose -f docker-compose.dev.yml up --build      # foreground
docker compose -f docker-compose.dev.yml up -d --build   # background
```

| Service | Default host port | Purpose |
|---|---|---|
| frontend | 3000 | React dev server (proxies `/api` to backend) |
| backend | 5000 | Express API (`GET /health`) |
| worker | — | BullMQ processors (mail, retention, FX) |
| mysql | 3306 | MySQL 8 (healthchecked) |
| redis | 6379 | Cache/queues/adapter |
| rustfs | 9000 (API) / 9001 (console) | Dev S3 storage |
| mailpit | 8025 (UI) / 1025 (SMTP) | Dev email capture |
| stripe-cli | — | Only with `--profile stripe`: forwards test webhooks to the backend |

Helper script (wraps the dev compose file):

```bash
./scripts/dev.sh up|upd|down|start|stop|restart|status|health
./scripts/dev.sh logs [svc] [--tail N] [--no-follow]
./scripts/dev.sh sh [svc]        # shell in a container (default backend)
./scripts/dev.sh open [web|api|mail|s3|all]
./scripts/dev.sh reset           # stop and DELETE all dev data volumes (destructive)
./scripts/dev.sh db-reset        # wipe + reseed only the dev database (root creds from .env)
./scripts/dev.sh doctor          # WSL2/Docker environment check
```

Typical first run: `up` → wait for frontend at http://localhost:3000 → seed
demo data (below) → log in as a demo account.

## Local production-like stack (no AWS)

Use this when you want to run the **production images** locally without any
AWS/RDS/S3 dependency. It uses the bundled MySQL/Redis containers and a local
S3-compatible store (RustFS) for uploads:

```bash
docker compose \
  -f docker-compose.prod.yml \
  -f docker-compose.local-prod.yml \
  --env-file .env up -d
```

| Service | URL |
|---|---|
| Frontend | `LOCAL_PUBLIC_ORIGIN` (default http://localhost:3000) |
| Backend API | http://localhost:5000 (`GET /health`) |
| RustFS S3 API | http://localhost:9000 (loopback/debug only) |
| RustFS console | http://localhost:9001 (`acgdevkey` / `acgdevsecret123`) |

Set `LOCAL_PUBLIC_ORIGIN` in `.env` to the URL you actually open in the
browser. Leave it at `http://localhost:3000` for desktop-only use, or set your
LAN/Tailscale origin to upload from a phone:

```env
LOCAL_PUBLIC_ORIGIN=http://100.75.101.24:3000
```

Use that same origin on every device. It is used for CORS/Socket.io and for
signing upload URLs, so mixing `localhost` and the IP breaks realtime features.

What the override changes:

- `S3_ENDPOINT` → `http://rustfs:9000` (server-to-server).
- `S3_PUBLIC_ENDPOINT` → `LOCAL_PUBLIC_ORIGIN` (browser presigned URLs).
- The frontend nginx (`frontend/nginx.local-prod.conf`) proxies
  `/acg-local/` → `rustfs:9000`, preserving the browser `Host` header so the
  S3 signature validates. Uploads and media GETs are therefore **same-origin**
  and work from localhost, LAN or Tailscale without exposing port 9000.
- `S3_BUCKET` → `acg-local`; access/secret keys → local RustFS credentials.
- CORS/API origins → `LOCAL_PUBLIC_ORIGIN`.
- Caddy is put behind a profile and is **not** started locally.

The nginx location hardcodes the `acg-local` bucket path. Keep the default
`S3_LOCAL_BUCKET` (`acg-local`) when using this stack, or update
`frontend/nginx.local-prod.conf` to match.

`docker-compose.prod.yml` still reads the `S3_*` values from `.env` for
interpolation, but the local stack never calls AWS. Data lives in the
`rustfs_data_local` Docker volume; media uploads work without any cloud
credentials.

First run (or after a schema change):

```bash
DC="docker compose -f docker-compose.prod.yml -f docker-compose.local-prod.yml --env-file .env"
$DC run --rm backend npm run migrate
$DC run --rm -e DEMO_SEED=1 backend npm run db:seed
```

Stop it with `$DC down` (add `-v` only if you also want to delete the local
database and media volumes).

## Database: migrations, reset, seeding

Migrations (Umzug, SQL in `backend/src/db/migrations/`):

```bash
# inside the backend container (or on host with backend/.env configured)
npm run migrate --prefix backend
docker compose -f docker-compose.dev.yml exec backend npm run migrate
```

Manual reset (destructive — requires the DB credentials and is guarded by
`ALLOW_DB_WIPE`):

```bash
npm run db:reset --prefix backend            # app user
npm run db:reset:admin --prefix backend      # root user (needs DB_NAME/DB_PASSWORD env)
```

Seeders (`backend/src/db/seeders/index.js` runs `NNN-*.js` in order; every
seeder is **idempotent** — safe to re-run):

```bash
npm run db:seed --prefix backend
# or: docker compose -f docker-compose.dev.yml run --rm --no-deps \
#       -e NODE_ENV=development backend node src/db/seeders/index.js
```

| Seeder | Contents |
|---|---|
| `001-categories.js` | Forum categories/tags (`Tag.findOrCreate` + slugify) |
| `002-demo-users.js` | Demo accounts below (roles via `Role`/`UserRole`). Skipped in production unless `DEMO_SEED=1`. |
| `003-demo-catalogue.js` | Creator tiers, marketplace items, gallery artworks, and library content with chapters & tags for both creators. |
| `004-demo-community.js` | Follows, subscriptions, a purchase + tips, forum categories/threads/replies, feed posts with likes/comments, DM conversation + message requests, reports (open/reviewing/resolved), and live ads. |

### Demo accounts

Default password for all: **`Demo1234!`** (override with `DEMO_PASSWORD`).

| Username | Email | Role | Seeded highlights |
|---|---|---|---|
| `aria_creator` | aria.creator@example.com | creator | Tiers “Supporter”/“Keel Club”, 4 marketplace items (signed print, portrait commission, digital bundle, enamel pin), 4 artworks, comic *Skyline Harbor* (3 chapters w/ pages) + novel *The Lighthouse Ledger* (3 text chapters), both tagged |
| `kenji_author` | kenji.author@example.com | creator | Tiers “Guild Initiate”/“Grandmaster Sage”, 3 marketplace items (dice vault, character sketch commission, digital manga vol. 1), 2 artworks, manga *Chronicles of the Starwoven Guild* (3 chapters w/ pages), tagged |
| `jordan_reader` | jordan.reader@example.com | user | Follows both creators; active Supporter + Guild Initiate subscriptions; a paid print purchase and tips to both creators; DM conversation with Aria; chapter/feed comments and likes |
| `mod_taylor` | mod.taylor@example.com | moderator | Demo reports in the queue (open, reviewing, and one resolved with a note) |
| `demo_admin` | demo.admin@example.com | admin | Full admin access (dashboard, ads — two live demo ads seeded, users) |

## Running without Docker (host)

```bash
# backend (needs reachable MySQL/Redis/S3 or the dev services running)
npm ci --prefix backend
npm start --prefix backend        # API on :5000 (npm run dev = nodemon)
npm run worker --prefix backend   # queues (second terminal)

# frontend (proxy targets http://backend:5000 — adjust for host runs)
npm ci --prefix frontend
npm start --prefix frontend       # dev server on :3000
```

## Testing

See [Testing Results](TESTING_RESULTS.md) for the commands and this build's
numbers. Short version:

```bash
CI=true npm test --prefix frontend -- --watchAll=false
npm run lint --prefix backend
npm test --prefix backend                                  # unit (DB suites skip)
docker compose -f docker-compose.dev.yml run --rm --no-deps \
  -e ACG_TEST_DB=dev -e NODE_ENV=test backend npm run test:integration
npm run build --prefix frontend
```

## Production deployment

Production runs the same images via `docker-compose.prod.yml` behind Caddy
(automatic TLS for `DOMAIN`). Checklist:

1. **Server**: Linux host with Docker Compose v2; size for MySQL/Redis +
   three app containers (frontend static server, backend, worker); open
   80/443 (Caddy) only — backend/MySQL/Redis stay on internal networks.
2. **Environment**: create `.env` from `.env.example` with **every value that
   has no default** filled (`JWT_SECRET`, DB/Redis passwords, S3 keys,
   `DOMAIN`, `ACME_EMAIL`, `CORS_ORIGIN`, Stripe keys if enabled). Never use
   dev defaults or demo passwords in production.
3. **Database**: `docker compose -f docker-compose.prod.yml exec backend npm run migrate`
   against the production database before first traffic. Back up MySQL and
   the object-storage bucket on a schedule (outside Compose).
4. **Build & start**:
   ```bash
   docker compose -f docker-compose.prod.yml build
   docker compose -f docker-compose.prod.yml up -d
   ```
   Manual equivalent: `npm ci --omit=dev --prefix backend`,
   `node src/index.js` (API) + `node src/worker.js` (worker),
   `npm run build --prefix frontend` served by Caddy/nginx with SPA fallback
   and `/api/` proxied to the backend.
5. **Verify**: `GET /health` on the API, load the SPA over HTTPS, log in with
   a real (non-demo) account, and confirm logs rotate
   (`winston-daily-rotate-file`, compose `json-file` limits in prod compose).
6. **Production exclusions** (automatic): devtools (`/dev` tester + reset) are
   blocked when `NODE_ENV=production`; demo seeders skip unless `DEMO_SEED=1`;
   debug UI flags are off in production frontend builds.

### EC2 full-stack deployment

The current production deployment is a single EC2 instance
(`ec2-34-228-175-28.compute-1.amazonaws.com`, project `/opt/acg-platform`).
CloudFront is unavailable in the Learner Lab, so Caddy serves HTTP on port 80
(no TLS/domain); the security group allows 80/443 and 5000.

| Piece | Choice |
|---|---|
| Entry | Caddy `:80` (`DOMAIN=:80` via `docker-compose.ec2.yml`) → `frontend:8080` (nginx SPA + `/api` and `/socket.io` proxy, same-origin) |
| App | `docker-compose.prod.yml` + `docker-compose.rds.yml` + `docker-compose.ec2.yml`; backend also publishes `5000` so the S3-hosted static frontend remains a working fallback |
| Database | Managed RDS MySQL (`acg-prod-db…`), selected by `docker-compose.rds.yml` (`DB_HOST/DB_PORT/DB_NAME/DB_USER/DB_PASSWORD` from `.env`). The bundled `mysql` container still runs as a fallback. |
| Media | S3 bucket `acg-platform-media-prod-…`, **instance role only** (`LabRole` via IMDS): leave `S3_ACCESS_KEY_ID`/`S3_SECRET_ACCESS_KEY` blank and set `S3_REGION=us-east-1` (virtual-hosted style). `S3_SESSION_TOKEN` is supported if temporary keys are ever used. |
| CORS | `CORS_ORIGIN` is a comma-separated list: EC2 IP, EC2 DNS name, and the S3 website origin. The media bucket allows `GET/PUT/HEAD` from those origins (`AllowedHeaders: *`, expose `ETag`). |
| Sessions | Refresh cookie follows the request protocol (`Secure` only over HTTPS), so same-origin HTTP keeps sessions across reloads; `JWT_ACCESS_TTL=12h` keeps the S3 fallback (cross-origin, `Secure` cookie dropped by the browser) usable within a session. |

```bash
# on EC2, in /opt/acg-platform
docker compose -f docker-compose.prod.yml -f docker-compose.rds.yml -f docker-compose.ec2.yml --env-file .env up -d
```

First-time database setup (migrations are not automatic):

```bash
docker compose -f docker-compose.prod.yml -f docker-compose.rds.yml run --rm backend npm run migrate
# demo data only, idempotent:
docker compose -f docker-compose.prod.yml -f docker-compose.rds.yml run --rm -e DEMO_SEED=1 backend npm run db:seed
```

EC2 disk is small (~1 GB free). Build images on a workstation and stream them
in instead of building on the instance:

```bash
docker compose -f docker-compose.prod.yml build frontend backend   # locally
docker save acg-backend:prod <frontend-image>:latest | gzip | ssh ubuntu@<ec2> 'gunzip | docker load'
docker image prune -a -f && docker builder prune -f                                # on EC2, reclaim cache
```

Do **not** build on EC2: the 6.7 GB root disk fills during the frontend build.
Verify with: SPA `GET /` 200, login + `POST /auth/refresh` (cookie survives
reload), presigned avatar PUT → `GET` 200, `GET /socket.io/?EIO=4&transport=polling` 200,
and the S3 website fallback still serving.

## Troubleshooting

| Problem | Fix |
|---|---|
| Port already in use | Set the matching `*_HOST_PORT` in `.env` (see table above) and restart. |
| Frontend loads but API calls fail (host run) | The CRA proxy expects `backend:5000`; prefer the Docker dev stack, or point the proxy/`REACT_APP_API_BASE` at your backend. |
| File changes not picked up (WSL) | Project must be on the Linux filesystem; otherwise `WATCH_POLLING=true`. |
| Login fails for a demo user | Re-run `npm run db:seed` (idempotent; repairs stale password hashes) and confirm you used the `DEMO_PASSWORD` from seeding. |
| `db:reset` refuses to run | Destructive resets are guarded by `ALLOW_DB_WIPE` — set it only when you intend to wipe that database. |
| Profile/artwork upload says “NetworkError” locally | Use the local production override so uploads go to RustFS, not AWS S3. The presigned URL host must equal the browser origin (`LOCAL_PUBLIC_ORIGIN`); confirm it starts with that origin and path `/acg-local/`. Test the proxy with a presigned GET/PUT through the frontend origin, not port 9000. |
| Uploads work on the host but fail from a phone | The phone cannot reach `localhost`. Set `LOCAL_PUBLIC_ORIGIN` to the LAN/Tailscale origin (e.g. `http://100.75.101.24:3000`), recreate `frontend backend worker`, and open that same URL on the phone. |
| Images/realtime break after changing `LOCAL_PUBLIC_ORIGIN` | Recreate the affected containers and use one origin everywhere; CORS, Socket.io and presigned URLs are all signed against `LOCAL_PUBLIC_ORIGIN`. |
