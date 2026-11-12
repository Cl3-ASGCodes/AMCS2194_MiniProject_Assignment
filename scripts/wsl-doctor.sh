#!/usr/bin/env bash
# Checks the usual WSL2 + Docker Desktop problems before you start the stack.
set -u
cd "$(dirname "$0")/.."
FAILED=0
ok()   { printf '  [ ok ]  %s\n' "$1"; }
warn() { printf '  [warn]  %s\n' "$1"; }
fail() { printf '  [FAIL]  %s\n' "$1"; FAILED=1; }
getv() { grep -E "^$1=" .env 2>/dev/null | tail -1 | cut -d= -f2- | sed 's/[[:space:]]*#.*//' | tr -d '[:space:]'; }

echo "ACG platform: WSL2 environment check"

# 1. Inside WSL?
IS_WSL=0
if grep -qi microsoft /proc/version 2>/dev/null; then IS_WSL=1; ok "running inside WSL"
else ok "native Linux/macOS (WSL-specific checks skipped)"; fi

# 2. Project location (only matters under WSL; /mnt/* is a normal mount point on native Linux)
if [ "$IS_WSL" -eq 1 ]; then
  case "$PWD" in
    /mnt/*) fail "project is on the Windows drive ($PWD). Move it into the Linux filesystem (e.g. ~/projects/) for 10-20x faster bind mounts and working file watching." ;;
    *) ok "project is on the Linux filesystem" ;;
  esac
fi

# 3. Docker
if command -v docker >/dev/null 2>&1; then
  if docker info >/dev/null 2>&1; then ok "Docker daemon reachable"
  else fail "Docker daemon not reachable. WSL: start Docker Desktop and enable WSL integration for this distro. Linux: sudo systemctl start docker, and add yourself to the docker group (sudo usermod -aG docker \$USER, then log in again)."; fi
  if docker compose version >/dev/null 2>&1; then ok "$(docker compose version | head -1)"
  else fail "'docker compose' (v2) not found. Update Docker Desktop."; fi
else
  fail "docker command not found. WSL: install Docker Desktop and enable WSL integration. Linux: install Docker Engine and the compose plugin."
fi

# 4. Memory
mem_mb=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)
if [ "$mem_mb" -ge 4000 ]; then ok "WSL has ${mem_mb} MB RAM"
else
  if [ "$IS_WSL" -eq 1 ]; then warn "WSL only has ${mem_mb} MB RAM. Raise 'memory' in C:\\Users\\<you>\\.wslconfig (see docs/wslconfig.example)."
  else warn "only ${mem_mb} MB RAM available; the full stack is comfortable with 4 GB or more."; fi
fi

# 5. .env
if [ -f .env ]; then ok ".env present"
else warn ".env missing. Dev runs on defaults; copy .env.example to .env to customise."; fi

# 6. Lockfiles
for d in backend frontend; do
  if [ -f "$d/package-lock.json" ]; then ok "$d/package-lock.json present"
  else warn "$d/package-lock.json missing. Run 'npm install' in $d (needed for production builds)."; fi
done

# 7. CRLF line endings
crlf=$(grep -rIl $'\r' --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=build . 2>/dev/null | head -5)
if [ -z "$crlf" ]; then ok "no CRLF line endings"
else
  warn "CRLF line endings found (can break shell scripts and entrypoints):"
  echo "$crlf" | sed 's/^/            /'
  echo "          fix: sed -i 's/\\r\$//' <file>   or   git add --renormalize ."
fi

# 8. Host ports already in use?
used=""
if [ "$IS_WSL" -eq 1 ] && command -v powershell.exe >/dev/null 2>&1; then
  used=$(powershell.exe -NoProfile -Command "(Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue).LocalPort | Sort-Object -Unique" 2>/dev/null | tr -d '\r')
elif command -v ss >/dev/null 2>&1; then
  used=$(ss -ltnH 2>/dev/null | awk '{print $4}' | sed 's/.*://' | sort -u)
fi
if [ -n "$used" ]; then
  for pair in "FRONTEND_HOST_PORT:3000" "BACKEND_HOST_PORT:5000" "MYSQL_HOST_PORT:3306" "REDIS_HOST_PORT:6379" "S3_HOST_PORT:9000" "S3_CONSOLE_HOST_PORT:9001" "MAILPIT_UI_HOST_PORT:8025"; do
    var=${pair%%:*}; def=${pair##*:}; port=$(getv "$var"); port=${port:-$def}
    if echo "$used" | grep -qx "$port"; then
      warn "port $port ($var) is already in use (is the stack already running? otherwise change $var in .env)"
    else ok "port $port ($var) is free"; fi
  done
else
  warn "could not list listening ports; skipping port check"
fi

echo
if [ "$FAILED" -eq 0 ]; then echo "Looks good. Start with: ./scripts/dev.sh up"; else echo "Fix the [FAIL] items above first."; exit 1; fi
