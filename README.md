# ACG Platform – Docker setup

Stack: React (CRA) · Node/Express · MySQL 8 · Redis · BullMQ worker · Socket.io · S3/R2 · Stripe.
Full library list, API list and difficulty ratings: **[docs/STACK.md](docs/STACK.md)**.

## Layout
```
acg-platform/
├── docker-compose.dev.yml     # hot reload + MinIO + Mailpit (+ optional Stripe CLI)
├── docker-compose.prod.yml    # Caddy HTTPS, internal DB/Redis, backend + worker
├── .env.example
├── caddy/Caddyfile
├── docs/STACK.md
├── backend/   (Dockerfile, package.json, src/index.js, src/worker.js, src/db/migrate.js ...)
└── frontend/  (Dockerfile, nginx.conf, package.json, public/index.html, src/index.js ...)
```
You supply the app source. The compose files expect these entry points:
`backend/src/index.js` (API), `backend/src/worker.js` (BullMQ worker), `backend/src/db/migrate.js` (umzug runner).

## One-time prep
```bash
cp .env.example .env            # fill in real values
(cd backend  && npm install)    # generates package-lock.json (needed by `npm ci` in prod)
(cd frontend && npm install)
```
Tailwind needs `frontend/tailwind.config.js` and `frontend/postcss.config.js` (`npx tailwindcss init -p`).

## Development
```bash
docker compose -f docker-compose.dev.yml up --build
docker compose -f docker-compose.dev.yml --profile stripe up   # also forward Stripe test webhooks
```
| Service | URL |
|---|---|
| Frontend (hot reload) | http://localhost:3000 |
| Backend API | http://localhost:5000 |
| Mailpit (captured email) | http://localhost:8025 |
| MinIO console (S3) | http://localhost:9001 (minioadmin / minioadmin) |
| MySQL / Redis | 127.0.0.1:3306 / 127.0.0.1:6379 |

After editing `package.json`, restart with `up --build -V` so the node_modules volumes refresh.
The Stripe profile needs `STRIPE_SECRET_KEY` (test key) in `.env`; it prints the webhook signing secret to put in `STRIPE_WEBHOOK_SECRET`.

## Production
```bash
docker compose -f docker-compose.prod.yml --env-file .env up --build -d
docker compose -f docker-compose.prod.yml run --rm backend npm run migrate
```
- Only ports 80/443 are public; Caddy manages the TLS certificate for `DOMAIN`.
- Uploads go to S3 or Cloudflare R2 (`S3_*` vars). There is no local uploads volume.
- Test locally with `DOMAIN=localhost` (self-signed cert).

## Conventions the compose files assume
- Routes live under `/api/v1/...` (nginx keeps the prefix). Stripe webhook: `POST /api/v1/webhooks/stripe` (needs the raw body).
- `app.set('trust proxy', 2)` (Caddy + nginx), plus `helmet()` and `express-rate-limit` with `rate-limit-redis`.
- S3 client: read `S3_ENDPOINT` (treat empty as unset) and `S3_FORCE_PATH_STYLE` for MinIO.
- Heavy work (sharp, translation, email, FX refresh) goes through BullMQ queues, processed by `worker.js`.
- Socket.io Redis adapter only matters with more than one backend replica:
```js
const { createAdapter } = require('@socket.io/redis-adapter');
const Redis = require('ioredis');
const opts = { host: process.env.REDIS_HOST, port: +process.env.REDIS_PORT, password: process.env.REDIS_PASSWORD };
const pub = new Redis(opts); const sub = pub.duplicate();
io.adapter(createAdapter(pub, sub));
```
- BullMQ needs `new Redis({ ...opts, maxRetriesPerRequest: null })` for its connections.
- Run migrations with umzug, not `sequelize.sync()`.
- Sanitize rich text on the server with `sanitize-html` (DOMPurify on the client is a second layer only).

## Useful commands
```bash
docker compose -f docker-compose.prod.yml logs -f backend worker
docker compose -f docker-compose.prod.yml up -d --scale worker=3
docker compose -f docker-compose.prod.yml exec mysql sh -c 'mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE"' > backup.sql
```
