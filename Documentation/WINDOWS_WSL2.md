# Running the ACG platform on Windows (WSL2 + Docker Desktop)

The dev stack runs on Windows 10 (22H2) or Windows 11 with WSL2 and Docker Desktop.
The one rule that matters most: **keep the project inside the WSL (Linux) filesystem, not under `C:\`.**

---

## 1. One-time Windows setup

Open **PowerShell as Administrator**:

```powershell
wsl --install -d Ubuntu        # skip if you already have a WSL2 distro
wsl --update
wsl -l -v                      # VERSION must be 2 for your distro
```
Reboot if asked, then open the Ubuntu app once to create your Linux user.

Install **Docker Desktop** and in its settings turn on:
- *General* → **Use the WSL 2 based engine**
- *Resources → WSL integration* → enable your Ubuntu distro, then **Apply & restart**

Recommended: install **VS Code** with the **WSL** extension.

## 2. Limit WSL memory (strongly recommended)

Without a limit, the `vmmem` process can take most of your RAM.

1. Copy `Documentation/wslconfig.example` to `C:\Users\<YourName>\.wslconfig`
2. Edit `memory` and `processors` (about half your hardware)
3. In PowerShell: `wsl --shutdown`, then start Docker Desktop again

## 3. Put the project in the Linux filesystem

Inside the Ubuntu terminal:

```bash
mkdir -p ~/projects && cd ~/projects
# Option A: from git
git clone <your-repo-url> acg-platform
# Option B: from the zip (copy it into WSL first, e.g. from Windows Explorer: \\wsl$\Ubuntu\home\<you>\projects)
unzip acg-platform.zip && cd acg-platform

code .        # opens VS Code connected to WSL
```
Why: bind mounts from `/mnt/c/...` are 10-20x slower, file watching (hot reload) is unreliable, and CRLF line endings can sneak in. Under `~/` none of that happens.

## 4. First run

```bash
cp .env.example .env                 # optional for dev; defaults work (no Node.js install needed on your PC)
bash scripts/wsl-doctor.sh           # checks WSL, Docker, location, ports, line endings; offers fixes
bash scripts/dev.sh up               # build and start
```

The doctor is interactive: it prompts before applying a fix. Use `bash scripts/wsl-doctor.sh --no-fix` to only report, `--yes` to accept all safe fixes, or `--json` for scripted use.
Open from your Windows browser:

| What | URL |
|---|---|
| Frontend | http://localhost:3000 |
| API | http://localhost:5000 |
| Mailpit (captured email) | http://localhost:8025 |
| S3 console (RustFS) | http://localhost:9001 (`acgdevkey` / `acgdevsecret123`) |

`localhost` from Windows reaches containers automatically. Inside a container, `localhost` is the container itself, so services talk to each other by name (`mysql`, `redis`, `rustfs`).

## 5. Daily workflow

```bash
./scripts/dev.sh up            # start, logs live (Ctrl+C to stop)
./scripts/dev.sh upd           # start in the background
./scripts/dev.sh status        # what is running
./scripts/dev.sh health        # do the website and API respond?
./scripts/dev.sh logs backend  # follow logs (--tail 100 --no-follow for a snapshot)
./scripts/dev.sh sh            # shell in backend (or: sh mysql)
./scripts/dev.sh restart worker
./scripts/dev.sh stop          # pause containers; 'start' resumes them
./scripts/dev.sh down          # remove containers
./scripts/dev.sh rebuild       # after editing package.json
./scripts/dev.sh build         # rebuild images
./scripts/dev.sh pull          # refresh service images
./scripts/dev.sh open mail     # open web / api / mail / s3 / all
./scripts/dev.sh clean         # remove containers and prune build cache
./scripts/dev.sh update        # git pull --ff-only, then rebuild
./scripts/dev.sh stripe        # also forward Stripe test webhooks
./scripts/dev.sh reset         # wipe MySQL / S3 dev data
```
Run these from the WSL terminal, not PowerShell. Use `docker compose` (v2), not `docker-compose`.

## 6. File watching

| Where the project lives | Setting in `.env` |
|---|---|
| `~/...` (WSL filesystem), **recommended** | leave `WATCH_POLLING=false`, `NODEMON_FLAGS=` |
| `/mnt/c/...` (not recommended) | `WATCH_POLLING=true` and `NODEMON_FLAGS=-L` (slow, high CPU) |

## 7. Testing from a phone on your LAN (mobile development)

1. In `.env` set `BACKEND_BIND=0.0.0.0`, then restart the stack.
2. Allow the Windows Firewall prompt for Docker Desktop (private networks).
3. Find your Windows IP (`ipconfig` in PowerShell, the Wi-Fi adapter's IPv4 address).
4. Point the mobile app's API base URL to `http://<windows-ip>:5000/api/v1`.

If the phone still can't connect, try `networkingMode=mirrored` in `.wslconfig` (Windows 11 22H2+), or check that the phone and PC are on the same network. Expo's dev server runs on Windows itself, outside Docker.

## 8. Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `docker: command not found` in Ubuntu | WSL integration is off. Docker Desktop → Settings → Resources → WSL integration → enable your distro. |
| `ports are not available: ... forbidden by its access permissions` | Windows (Hyper-V) reserved that port range. Check with `netsh interface ipv4 show excludedportrange protocol=tcp` and change the host port in `.env` (e.g. `MYSQL_HOST_PORT=3307`). |
| `port is already allocated` / `address already in use` | Something else uses it (a local MySQL service, IIS, another Docker project). Run `./scripts/wsl-doctor.sh`, then stop it or change the port in `.env`. |
| `exec ... no such file or directory` or `^M` errors | CRLF line endings. `.gitattributes` prevents this for new clones. Fix existing files with `sed -i 's/\r$//' <file>` or `git add --renormalize .` |
| Hot reload doesn't fire | Project is on `/mnt/c`. Move it to `~/`, or enable polling (section 6). |
| Everything is slow, `vmmem` uses lots of RAM | Add `.wslconfig` limits (section 2). Make sure the project is not on `/mnt/c`. |
| New npm package not found in the container | `node_modules` live in a container volume. Run `./scripts/dev.sh rebuild`. |
| Not sure what is running | `./scripts/dev.sh status`, then `./scripts/dev.sh health` to test the website and API. |
| Need the logs without following them | `./scripts/dev.sh logs --tail 100 --no-follow` (add `backend` or another service to narrow it). |
| A port stays busy and `.env` needs changing | Re-run `./scripts/wsl-doctor.sh`; when it offers a free port, answer `y` (it backs up `.env` first). |
| I want the latest code from git | `./scripts/dev.sh update` (refuses to run if you have uncommitted changes). |
| Files created by containers are owned by root | `sudo chown -R $USER:$USER .` in the project folder. |
| Containers can't reach the internet (VPN, corporate network) | Docker Desktop → Settings → Docker Engine → add `"dns": ["8.8.8.8", "1.1.1.1"]`, then restart. |
| MySQL refuses to start after a crash or forced shutdown | `./scripts/dev.sh reset` (deletes dev data) and start again. |
| Docker Desktop hangs on start | `wsl --shutdown` in PowerShell, then start Docker Desktop again. |

## 9. Production note

Docker Desktop is for development. Deploy the production compose file (`docker-compose.prod.yml`) to a Linux server. You can try it locally with `DOMAIN=localhost` in `.env`, but ports 80/443 must be free on Windows (stop IIS or other web servers first), and Caddy will use a self-signed certificate.
