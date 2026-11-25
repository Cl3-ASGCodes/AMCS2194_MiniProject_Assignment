# ACG Platform

An Anime / Comic / Games community platform.
**Stack:** React · Node.js (Express) · MySQL · Redis · background worker · S3-style file storage · Stripe.

This folder contains everything needed to run the whole thing on your own computer with **Docker**, so you don't have to install MySQL, Redis or Node yourself.

**Where to start**

| You are... | Go to |
|---|---|
| On **Windows** and new to this | **[Part A: Windows, step by step](#part-a-windows-step-by-step-no-experience-needed)** |
| Already know your way around | [Part C: Linux / macOS](#part-c-linux--macos) or [Part E: Developer notes](#part-e-developer-notes) |
| Ready to put it on a server | [Part D: Production](#part-d-production-for-later) |

---

# Part A: Windows, step by step (no experience needed)

**Time needed:** about 45–60 minutes the first time (most of it is waiting for downloads).
**After that,** starting the project takes about one minute.

You don't need to understand any of this to follow the steps. You only need to **copy, paste and press Enter**.

## A0. Words you will see

| Word | What it means, in plain language |
|---|---|
| **Terminal** | A window where you type (or paste) text commands instead of clicking. |
| **WSL / Ubuntu** | A small, built-in Linux computer that lives inside your Windows PC. Developer tools run best there. |
| **Docker Desktop** | A program that runs the project's parts (database, website, etc.) in separate sealed boxes called **containers**. |
| **Container** | One sealed box with one program inside (for example, the database). You never open them by hand. |
| **Command** | One line of text you paste into the terminal, then press **Enter**. |
| `~` | Shortcut for "my home folder inside Ubuntu". |

## A1. Check your computer (2 minutes)

You need:
- **Windows 10 (version 22H2) or Windows 11**
- **8 GB of RAM** at least (**16 GB** is much more comfortable)
- **25 GB of free disk space**
- **Administrator rights** on the PC (you can click "Yes" on permission pop-ups)

How to check:
1. **Windows version:** press the **Windows key + R**, type `winver`, press Enter. A small window shows your version.
2. **RAM and virtualization:** press **Ctrl + Shift + Esc** to open Task Manager → click **Performance** → click **CPU**. In the bottom-right look for **Virtualization: Enabled**.
   - If it says **Disabled**, you must turn it on in your computer's BIOS (search the web for: *"enable virtualization" + your computer model*). Docker will not work without it.

## A2. Install Ubuntu inside Windows (10 minutes)

1. Click the **Start** button and type `PowerShell`.
2. **Right-click** "Windows PowerShell" → **Run as administrator** → click **Yes**.
3. A blue/black window opens. Paste this and press **Enter**:

```powershell
wsl --install -d Ubuntu
```

4. Wait until it finishes (it may show progress bars). When it says to **restart**, restart your PC.
5. After the restart, a window called **Ubuntu** opens by itself and says *"Installing, this may take a few minutes…"*. (If it doesn't open, click Start and type `Ubuntu`.)
6. It then asks you to create a user:
   - **Enter new UNIX username:** type a short name with no spaces (for example `sam`) and press Enter.
   - **New password:** choose a password and press Enter.
   - **⚠️ When you type a password nothing appears on screen. No dots, no stars. That's normal.** Just type it and press Enter. Do it again to confirm.
   - **Write the password down.** You will need it later.

**Check it worked:** open PowerShell again (normal, not administrator) and run:

```powershell
wsl -l -v
```

You should see **Ubuntu** with **VERSION 2**. If it says `1`, run `wsl --set-version Ubuntu 2`.

> If you see an error mentioning "virtualization" or `0x80370102`, go back to A1 and enable virtualization in BIOS.
> If you see "WSL 2 requires an update to its kernel component", run `wsl --update` in PowerShell.

## A3. Install Docker Desktop (10 minutes)

1. Go to **https://www.docker.com/products/docker-desktop/** and download **Docker Desktop for Windows**.
2. Run the installer. **Keep "Use WSL 2 instead of Hyper-V" ticked.** Click through until it finishes, then **restart** if asked.
3. Open **Docker Desktop** from the Start menu.
4. Accept the license agreement. You can **skip sign-in** (look for "Continue without signing in" or "Skip") and skip any survey.
5. Wait until the bottom-left of the Docker window shows a **green "Engine running"**. This can take a minute or two the first time.
6. Turn on Ubuntu support:
   - Click the **⚙ Settings** gear (top right).
   - **General** → make sure **"Use the WSL 2 based engine"** is ticked.
   - **Resources → WSL integration** → switch **Ubuntu** **ON** → click **Apply & restart**.

> Docker Desktop is free for personal use, education and small businesses. Larger companies need a paid subscription. Check Docker's pricing page if you're unsure.

Docker keeps running in the background. You'll see a small **whale icon** near the clock (it may be hidden under the **^** arrow).

## A4. Stop Docker from eating all your memory (3 minutes)

Without this step, Docker may use most of your RAM and slow your whole PC.

1. Open **PowerShell** (normal is fine) and paste:

```powershell
notepad $env:USERPROFILE\.wslconfig
```

2. Notepad asks *"Do you want to create a new file?"* → click **Yes**.
3. Paste **one** of the following, depending on your RAM:

**8 GB RAM**
```ini
[wsl2]
memory=4GB
processors=2
swap=2GB

[experimental]
autoMemoryReclaim=gradual
sparseVhd=true
```

**16 GB RAM**
```ini
[wsl2]
memory=6GB
processors=4
swap=2GB

[experimental]
autoMemoryReclaim=gradual
sparseVhd=true
```

**32 GB RAM or more**
```ini
[wsl2]
memory=8GB
processors=6
swap=2GB

[experimental]
autoMemoryReclaim=gradual
sparseVhd=true
```

4. Press **Ctrl + S** to save, then close Notepad.
5. In PowerShell, run this to apply the change, then open Docker Desktop again and wait for **Engine running**:

```powershell
wsl --shutdown
```

## A5. Install VS Code, the editor (5 minutes, recommended)

1. Download and install **Visual Studio Code** from **https://code.visualstudio.com/** (keep the default options).
2. Open it → click the **Extensions** icon on the left (four squares) → search **WSL** → install the one by **Microsoft**.

## A6. Open Ubuntu and test Docker (2 minutes)

1. Click **Start**, type `Ubuntu`, press **Enter**. A black window opens. **This is where you will type all project commands from now on** (not PowerShell).
2. Paste this and press Enter:

```bash
docker run --rm hello-world
```

You should see a message containing **"Hello from Docker!"**. 🎉 Docker works.

> **How to paste in the Ubuntu window:** right-click anywhere in it, or press **Ctrl + Shift + V**.
> **Don't type the `$` sign** if you see one in other guides. It only marks the start of a command.
> **Seeing `docker: command not found`?** Go back to A3 step 6 and switch Ubuntu **ON** under WSL integration.

## A7. Put the project in the right place (5 minutes)

> ### ⚠️ The most important rule
> **Keep the project inside Ubuntu's folders, NOT in your normal Windows folders** (not on the Desktop, not in Downloads, not anywhere under `C:\`).
> On Windows folders the project is 10–20 times slower and live-reload stops working.

1. In the Ubuntu window, create a folder and open it:

```bash
mkdir -p ~/projects && cd ~/projects
```

2. Open that Ubuntu folder in a normal Windows Explorer window:

```bash
explorer.exe .
```

3. **Drag the `acg-platform.zip` file** into that Explorer window. (It's now inside Ubuntu.)
4. Back in the Ubuntu window, install the unzip tool (it asks for your Ubuntu password; typing shows nothing, that's normal):

```bash
sudo apt update && sudo apt install -y unzip
```

5. Unzip the project and go into it:

```bash
unzip acg-platform.zip
cd acg-platform
```

6. Check you're in the right place:

```bash
ls
```

You should see files like `docker-compose.dev.yml`, `README.md`, `backend`, `frontend`, `scripts`.

> **Can't find your files later?** In the project folder, run `explorer.exe .` to open it in Windows Explorer. You can also paste `\\wsl$\Ubuntu\home\YOURNAME\projects\acg-platform` into the Explorer address bar (replace `YOURNAME` with your Ubuntu username).

## A8. Run the health check (1 minute)

```bash
bash scripts/wsl-doctor.sh
```

Every line should start with **[ ok ]**. Lines starting with **[warn]** about `.env` or `package-lock.json` can be ignored for now. If you see **[FAIL]**, read the message. It tells you exactly what to fix (usually: start Docker Desktop, or move the project into `~/projects`).

When you run it in a terminal it also offers to fix simple problems (start Docker, create `.env`, fix line endings, free a busy port). Answer **y** to apply a fix or press **Enter** to skip. To only look, never change anything, run `bash scripts/wsl-doctor.sh --no-fix`.

## A9. Start the project (first time: 5–15 minutes)

Make sure **Docker Desktop is open and shows "Engine running"**, then:

```bash
bash scripts/dev.sh up
```

What happens: Docker downloads and builds everything (several GB the first time). Lots of text scrolls by. That's normal. **Do not close the window.**

**It's ready when** you see lines like these (the order can vary):

```
frontend-1  | Compiled successfully!
backend-1   | api listening on 5000
worker-1    | worker started
```

Now open your web browser (Chrome, Edge...) and go to:

### 👉 http://localhost:3000

You should see the ACG Platform home page with a checklist of backend modules marked **Ready** or **Planned**. If the page loads, **everything works**.

Other pages you can open:

| Address | What it is |
|---|---|
| http://localhost:3000 | The website |
| http://localhost:5000/health | The API's status |
| http://localhost:8025 | **Mailpit**: shows emails the app "sends" while testing (nothing really leaves your PC) |
| http://localhost:9001 | **File storage console**. Login: `acgdevkey` / `acgdevsecret123` |

> The home page links to the delivered module pages: marketplace/tiers, checkout, subscriptions, tips, purchases, skins, posts/feed, forum, moderation/reports, admin ads/user status and public ads. Reader, artwork and chat remain **Planned**.

## A10. Stop, and start again later

**To stop:** click in the Ubuntu window and press **Ctrl + C**, then run:

```bash
bash scripts/dev.sh down
```

`down` removes the containers. If you only want to pause them, use `bash scripts/dev.sh stop`; later `bash scripts/dev.sh start` resumes them without rebuilding. `bash scripts/dev.sh status` shows what is running, and `bash scripts/dev.sh health` checks the website and API.

**To start again another day**, do these 4 things:
1. Open **Docker Desktop** and wait for **Engine running**.
2. Open **Ubuntu** (Start → type `Ubuntu`).
3. Run:

```bash
cd ~/projects/acg-platform
bash scripts/dev.sh up
```

4. Open http://localhost:3000.

**When you're completely done for the day,** quit Docker Desktop (right-click the whale icon → **Quit**) and run `wsl --shutdown` in PowerShell. This gives your RAM back to Windows.

## A11. Editing the code

In the Ubuntu window, inside the project folder, run:

```bash
code .
```

VS Code opens, connected to Ubuntu (the first time it installs a helper, so wait a moment). Edit a file in `frontend/src`, press **Ctrl + S**, and the browser refreshes by itself.

## A12. If something goes wrong

**Always try first:** `bash scripts/wsl-doctor.sh`. It checks the most common problems and tells you what to do.

| What you see | What to do |
|---|---|
| `docker: command not found` | Docker Desktop → ⚙ Settings → Resources → **WSL integration** → switch **Ubuntu** ON → Apply & restart. |
| `Cannot connect to the Docker daemon` | Docker Desktop isn't running. Open it and wait for **Engine running**. |
| `port is already allocated` or `address already in use` | Another program uses that port. Easiest fix: run `cp .env.example .env`, open it with `code .env`, change the port numbers near the bottom (for example `MYSQL_HOST_PORT=3307`), save, and run `up` again. |
| `forbidden by its access permissions` (a port error) | Windows reserved that port. Same fix as above: pick another port in `.env`. |
| The page at localhost:3000 doesn't load yet | Wait 1–2 minutes and refresh. The first build is slow. Look at the Ubuntu window for the words **Compiled successfully**. |
| A ❌ next to Database or Cache on the page | They may still be starting. Refresh after 30 seconds. If it stays, run `bash scripts/dev.sh logs mysql` (or `redis`) and read the last lines. |
| Everything is slow / the PC freezes | Do step **A4** (memory limit) and make sure the project is in `~/projects`, not on a Windows folder. Close Chrome tabs. |
| Weird `^M` or `no such file or directory` errors | Windows line endings got into a file. Run: `sed -i 's/\r$//' scripts/*.sh` and try again. |
| I changed `package.json` and the new package is missing | Run `bash scripts/dev.sh rebuild`. |
| Docker Desktop won't start / hangs | In PowerShell run `wsl --shutdown`, then open Docker Desktop again. |
| No internet inside the containers (VPN / work network) | Docker Desktop → Settings → **Docker Engine**, add `"dns": ["8.8.8.8", "1.1.1.1"]` inside the braces, then **Apply & restart**. |
| I want to wipe everything and start fresh | `bash scripts/dev.sh reset` (type `y`) deletes the database volume and files. To wipe only the DB and reload `backend/src/seed.sql`, use `bash scripts/dev.sh db-reset`: it loads `.env`, passes `MYSQL_ROOT_PASSWORD` into the backend container as `DB_PASSWORD`, and runs `npm run db:reset -- --confirm=<DB_NAME>`. If the app DB user lacks database-level `CREATE`/`DROP` privileges, use this root-credential command instead of the API or plain `npm run db:reset`. DB reset is enabled in dev by default (`ALLOW_DB_WIPE=true`; set it to `false` to disable). |

**Asking for help?** Run `bash scripts/dev.sh logs`, wait a few seconds, press **Ctrl + C**, then copy the last 50 lines of text and send them along with your question. Also mention the step number where you got stuck.

More detail for advanced users: **[Documentation/WINDOWS_WSL2.md](Documentation/WINDOWS_WSL2.md)**.

## A13. Testing the site on your phone (optional)

1. Phone and PC must be on the **same Wi-Fi**.
2. In Ubuntu, in the project folder: `cp .env.example .env`, then `code .env` and change `BACKEND_BIND=127.0.0.1` to `BACKEND_BIND=0.0.0.0`. Save.
3. Restart: `bash scripts/dev.sh down`, then `bash scripts/dev.sh up`.
4. If Windows asks about **Firewall**, click **Allow** (private networks).
5. Find your PC's address: in PowerShell run `ipconfig` and look for **IPv4 Address** under your Wi-Fi adapter (something like `192.168.1.25`).
6. On your phone, the API is at `http://192.168.1.25:5000/health` (use your own address).

---

# Part B: Everyday commands (cheat sheet)

Run these in the **Ubuntu** window, inside the project folder (`cd ~/projects/acg-platform`).

| I want to... | Command |
|---|---|
| Start the project (see the logs live) | `bash scripts/dev.sh up` |
| Start it in the background | `bash scripts/dev.sh upd` |
| Stop it and remove the containers | `bash scripts/dev.sh down` |
| Pause it (keep the containers) | `bash scripts/dev.sh stop` |
| Resume after `stop` | `bash scripts/dev.sh start` |
| Restart it | `bash scripts/dev.sh restart` |
| See what is running | `bash scripts/dev.sh status` |
| Check the website and API respond | `bash scripts/dev.sh health` |
| Watch the logs | `bash scripts/dev.sh logs` (or `logs backend`) |
| Print the last 100 log lines and exit | `bash scripts/dev.sh logs --tail 100 --no-follow` |
| Open a command line inside the backend | `bash scripts/dev.sh sh` (or `sh mysql`) |
| Open the site, mail or storage console | `bash scripts/dev.sh open` (or `open mail`, `open s3`, `open all`) |
| Validate the compose file | `bash scripts/dev.sh config` |
| List the stack's images | `bash scripts/dev.sh images` |
| Watch CPU / memory use | `bash scripts/dev.sh stats` |
| Rebuild after changing `package.json` | `bash scripts/dev.sh rebuild` |
| Build the images | `bash scripts/dev.sh build` |
| Pull the images | `bash scripts/dev.sh pull` |
| Remove containers and prune build cache | `bash scripts/dev.sh clean` |
| Update from git and rebuild | `bash scripts/dev.sh update` |
| Test Stripe payments webhooks | `bash scripts/dev.sh stripe` |
| Wipe all test data | `bash scripts/dev.sh reset` |
| Check my setup for problems | `bash scripts/wsl-doctor.sh` |

---

# Part C: Linux / macOS

Works as-is with Docker Engine and the `docker compose` plugin (or Docker Desktop on macOS):

```bash
bash scripts/wsl-doctor.sh      # WSL-only checks are skipped automatically
bash scripts/dev.sh up
```
- Add yourself to the `docker` group: `sudo usermod -aG docker $USER`, then log out and in.
- Dev containers run as root, so files they create in the project are root-owned: `sudo chown -R $USER:$USER .`
- Fedora/RHEL (SELinux): add `:z` to the bind mounts in `docker-compose.dev.yml` (for example `./backend:/usr/src/app:z`).
- Keep `WATCH_POLLING=false` on Linux. On macOS set `WATCH_POLLING=true` and `NODEMON_FLAGS=-L` in `.env` if hot reload doesn't fire.

---

# Part D: Production (for later)

Docker Desktop on Windows is for development. Run production on a **Linux server**.

```bash
cp .env.example .env            # fill in EVERY value (passwords, domain, Stripe keys, storage...)
```

Generate the lock files once (no Node.js install needed; this uses Docker):
```bash
docker run --rm --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD/backend":/w  -w /w node:20-alpine npm install --package-lock-only
docker run --rm --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD/frontend":/w -w /w node:20-alpine npm install --package-lock-only
```

Start it, then create the database tables:
```bash
docker compose -f docker-compose.prod.yml --env-file .env up --build -d
docker compose -f docker-compose.prod.yml run --rm backend npm run migrate
```
- Only ports **80/443** are public. **Caddy** gets and renews the HTTPS certificate for `DOMAIN` automatically (the domain's DNS must point at the server).
- MySQL, Redis and the backend are **not** reachable from the internet.
- Uploads go to S3 or Cloudflare R2 (the `S3_*` settings). There is no local uploads volume.
- To test locally, set `DOMAIN=localhost` (self-signed certificate; ports 80/443 must be free).

Useful commands:
```bash
docker compose -f docker-compose.prod.yml logs -f backend worker
docker compose -f docker-compose.prod.yml up -d --scale worker=3
docker compose -f docker-compose.prod.yml exec mysql sh -c 'mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE"' > backup.sql
```

---

# Part E: Developer notes

## What's in the folder
```
acg-platform/
├── docker-compose.dev.yml     # hot reload + RustFS (S3) + Mailpit (+ optional Stripe CLI)
├── docker-compose.prod.yml    # Caddy HTTPS, internal DB/Redis, backend + worker
├── .env.example               # all settings (copy to .env)
├── caddy/Caddyfile
├── scripts/                   # dev.sh (stack commands), wsl-doctor.sh (checks + fixes)
├── Documentation/             # canonical docs, ui-redesign/, archive/, wslconfig.example
├── backend/                   # Express API + BullMQ worker
│   ├── src/                   # app, modules, services, queues, db models/migrations, locales
│   ├── tests/                 # Jest + supertest
│   └── docs/                  # ERD changes
└── frontend/                  # React (CRA) + nginx for prod
    ├── src/                   # pages, components, auth, i18n, styles
    └── public/
```
The backend and frontend are working implementations, not empty starters. The compose files expect these entry points: `backend/src/index.js` (API), `backend/src/worker.js` (BullMQ worker), `backend/src/db/migrate.js` (umzug migration runner). Database models, migrations and seeders live under `backend/src/db`.

## Manual database reset

`bash scripts/dev.sh db-reset` is the preferred dev-only reset when the app DB user cannot create or drop databases. It reads `MYSQL_ROOT_PASSWORD` and `MYSQL_DATABASE` from `.env`, passes them to the backend container as root DB credentials, and runs the existing reset script with typed confirmation.

From `backend/` with the root `.env` loaded, the equivalent command is:

```bash
set -a; . ../.env; set +a
npm run db:reset:admin -- --confirm="$MYSQL_DATABASE"
```

`DB_ROOT_USER` defaults to `root`. The account must have `CREATE` and `DROP` privileges for `DB_NAME`. After a reset, mint a new dev token because the seeded users replace all existing accounts.

Full library list, API list and difficulty ratings: **[Documentation/STACK.md](Documentation/STACK.md)**.

As-built product/agent handoff: **[Documentation/PRODUCT_AGENT_HANDOFF.md](Documentation/PRODUCT_AGENT_HANDOFF.md)** — current endpoints, conventions, drift/gaps and verification state.

External API account/free-tier research: **[Documentation/EXTERNAL_API_RESEARCH.md](Documentation/EXTERNAL_API_RESEARCH.md)** — pending integrations, required credentials, free tiers and current repo gaps.

### Documentation map

| Status | Documents |
|---|---|
| Canonical | `README.md`, [Product/agent handoff](Documentation/PRODUCT_AGENT_HANDOFF.md), [test cases](Documentation/TEST_CASES.md), [ERD changes](backend/docs/ERD_changes.md) |
| Active plan | [UI redesign plan](Documentation/ui-redesign/UI_REDESIGN_PLAN.md) |
| Supporting intent | [Stack notes](Documentation/STACK.md), [external API research](Documentation/EXTERNAL_API_RESEARCH.md), [Windows/WSL2 runbook](Documentation/WINDOWS_WSL2.md), [agent guideline](AGENT_GUIDELINE.md), [validation spec](Documentation/ACG%20Platform%20Module%20Validation%20Specification.md), [seed compatibility spec](Documentation/SEED_DATA_COMPATIBILITY_SPEC.md), [UX brief](Documentation/UX_ORIGINAL_PLAN_BRIEF.md), [UX guide](Documentation/UX_REGENERATION_GUIDE.md) |
| Historical archive | [agent cross-check](Documentation/archive/AGENT_HANDOFF_CROSSCHECK.md), [progress export](Documentation/archive/PROGRESS_HANDOFF.md), [post-test report](Documentation/archive/POST_TEST_REPORT.md), [Phase C plan](Documentation/archive/FRONTEND_USABILITY_UPDATE_PLAN.md) |

Work continues on the current branch; older documents that mention `dev` as a target are historical intent, not a merge instruction.

## Conventions the compose files assume
- Routes live under `/api/v1/...` (nginx keeps the prefix). Stripe webhook: `POST /api/v1/payments/webhook` (needs the raw body).
- `app.set('trust proxy', 1)` (behind Caddy / nginx), plus `helmet()` and `express-rate-limit`; limits are process-local because no shared `rate-limit-redis` store is configured.
- S3 client: read `S3_ENDPOINT` (treat empty as unset); `forcePathStyle` is hardcoded `true` for RustFS-compatible storage, so `S3_FORCE_PATH_STYLE` in compose is legacy/no-op.
- Presigned URLs that the browser will call must be signed against `S3_PUBLIC_ENDPOINT` (dev: `http://localhost:9000`), not the Docker hostname `rustfs`. Fall back to `S3_ENDPOINT` when it is unset (prod).
- Heavy work goes through BullMQ queues `mail`, `retention`, and `fx`, processed by `worker.js`. BullMQ connections need `maxRetriesPerRequest: null`.
- Socket.io Redis adapter only matters with more than one backend replica:
```js
const { createAdapter } = require('@socket.io/redis-adapter');
const Redis = require('ioredis');
const opts = { host: process.env.REDIS_HOST, port: +process.env.REDIS_PORT, password: process.env.REDIS_PASSWORD };
const pub = new Redis(opts); const sub = pub.duplicate();
io.adapter(createAdapter(pub, sub));
```
- Run migrations with umzug, not `sequelize.sync()`.
- Sanitize rich text on the server with `sanitize-html` (DOMPurify on the client is a second layer only).
- Styling is plain CSS under `frontend/src/styles`, imported through `app.css`; Tailwind is installed but no config is used.
