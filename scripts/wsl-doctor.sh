#!/usr/bin/env bash
# Preflight checks for the dev stack. Runs read-only by default when piped;
# in a terminal it offers to fix the safe, reversible problems it finds.
set -u
cd "$(dirname "$0")/.."

CNT_OK=0
CNT_WARN=0
CNT_FAIL=0
FAILED=0
JRESULTS=""
JSON=0
QUIET=0
ASSUME_YES=0
CHECK_PORTS=1
INTERACTIVE=0
MODE=auto

usage() {
  cat <<'USAGE'
Usage: ./scripts/wsl-doctor.sh [options]

Checks WSL2 + Docker Desktop setup and the project layout before starting the stack.

Options:
  --fix        prompt to fix each fixable issue (default in a terminal)
  --no-fix     only report problems, never prompt
  --yes        accept all safe fixes without prompting
  --quiet      only print warnings and failures
  --json       machine-readable output (implies --no-fix)
  --no-ports   skip the (slow) host port check
  -h, --help   show this help

Exit status: 0 when no [FAIL] remains, 1 otherwise.
USAGE
}

for arg in "$@"; do
  case "$arg" in
    --fix)      MODE=fix ;;
    --no-fix)   MODE=no-fix ;;
    --yes|-y)   ASSUME_YES=1 ;;
    --quiet|-q) QUIET=1 ;;
    --json)     JSON=1 ;;
    --no-ports) CHECK_PORTS=0 ;;
    -h|--help)  usage; exit 0 ;;
    *) echo "unknown option: $arg" >&2; usage >&2; exit 2 ;;
  esac
done

if [ "$JSON" -eq 1 ]; then
  MODE=no-fix
fi
if [ "$MODE" = "auto" ]; then
  if [ -t 0 ]; then MODE=fix; else MODE=no-fix; fi
fi
if [ "$MODE" = "fix" ]; then INTERACTIVE=1; fi

json_escape() {
  printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g' -e 's/\t/\\t/g'
}

add_json() {
  [ "$JSON" -eq 1 ] || return 0
  esc=$(json_escape "$2")
  JRESULTS="${JRESULTS}${JRESULTS:+,}{\"level\":\"$1\",\"message\":\"$esc\"}"
}

ok() {
  CNT_OK=$((CNT_OK + 1))
  add_json ok "$1"
  [ "$JSON" -eq 1 ] && return 0
  [ "$QUIET" -eq 1 ] && return 0
  printf '  [ ok ]  %s\n' "$1"
}

warn() {
  CNT_WARN=$((CNT_WARN + 1))
  add_json warn "$1"
  [ "$JSON" -eq 1 ] && return 0
  printf '  [warn]  %s\n' "$1"
}

fail() {
  CNT_FAIL=$((CNT_FAIL + 1))
  FAILED=1
  add_json fail "$1"
  [ "$JSON" -eq 1 ] && return 0
  printf '  [FAIL]  %s\n' "$1"
}

section() {
  [ "$JSON" -eq 1 ] && return 0
  [ "$QUIET" -eq 1 ] && return 0
  printf '\n%s\n' "$1"
}

have() { command -v "$1" >/dev/null 2>&1; }

getv() {
  grep -E "^$1=" .env 2>/dev/null | tail -1 | cut -d= -f2- |
    sed 's/[[:space:]]*#.*//' | tr -d '[:space:]'
}

setv() {
  key=$1
  val=$2
  [ -f .env ] || cp .env.example .env
  backup=".env.bak.$(date +%Y%m%d%H%M%S)"
  cp .env "$backup"
  if grep -qE "^${key}=" .env; then
    sed -i "s|^${key}=.*|${key}=${val}|" .env
  else
    printf '%s=%s\n' "$key" "$val" >>.env
  fi
}

# Prompt only when we are running interactively. --yes bypasses this for safe fixes.
ask_manual() {
  [ "$INTERACTIVE" -eq 1 ] || return 1
  printf '%s [y/N] ' "$1"
  if [ -r /dev/tty ]; then
    read -r reply </dev/tty || reply=""
  else
    read -r reply || reply=""
  fi
  case "$reply" in
    y | Y | yes | YES) return 0 ;;
    *) return 1 ;;
  esac
}

ask() {
  [ "$INTERACTIVE" -eq 1 ] || return 1
  [ "$ASSUME_YES" -eq 1 ] && return 0
  ask_manual "$1"
}

[ "$JSON" -eq 1 ] || echo "ACG platform: environment check"

# ---------------------------------------------------------------------------
section "Environment"
IS_WSL=0
if grep -qi microsoft /proc/version 2>/dev/null; then
  IS_WSL=1
  ok "running inside WSL"
else
  ok "native Linux/macOS (WSL-specific checks skipped)"
fi

if [ "$IS_WSL" -eq 1 ] && have wsl.exe; then
  wsl_list=$(wsl.exe -l -v 2>/dev/null | tr -d '\0\r')
  if printf '%s\n' "$wsl_list" | grep -qE '[[:space:]]2[[:space:]]*$'; then
    ok "WSL distro is using version 2"
  elif printf '%s\n' "$wsl_list" | grep -qE '[[:space:]]1[[:space:]]*$'; then
    warn "a WSL distro is version 1. In PowerShell run: wsl --set-version <distro> 2"
  else
    warn "could not determine the WSL distro version"
  fi
fi

if [ "$IS_WSL" -eq 1 ] && have powershell.exe; then
  hyper=$(powershell.exe -NoProfile -Command \
    "(Get-CimInstance Win32_ComputerSystem).HypervisorPresent" 2>/dev/null | tr -d '\r')
  case "$hyper" in
    True | true) ok "virtualization/hypervisor is enabled" ;;
    *) warn "virtualization looks disabled; enable it in BIOS (Docker will not work without it)" ;;
  esac
fi

# ---------------------------------------------------------------------------
section "Project location"
if [ "$IS_WSL" -eq 1 ]; then
  case "$PWD" in
    /mnt/*)
      fail "project is on the Windows drive ($PWD). Move it to the Linux filesystem (e.g. ~/projects/) for 10-20x faster bind mounts and working file watching."
      ;;
    *) ok "project is on the Linux filesystem" ;;
  esac
else
  ok "project path: $PWD"
fi

# ---------------------------------------------------------------------------
section "Resources"
mem_mb=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)
if [ "$mem_mb" -ge 4000 ]; then
  if [ "$IS_WSL" -eq 1 ]; then ok "WSL has ${mem_mb} MB RAM"; else ok "${mem_mb} MB RAM available"; fi
elif [ "$IS_WSL" -eq 1 ]; then
  warn "WSL only has ${mem_mb} MB RAM. Raise 'memory' in C:\\Users\\<you>\\.wslconfig (see Documentation/wslconfig.example)."
else
  warn "only ${mem_mb} MB RAM available; the full stack is comfortable with 4 GB or more."
fi

disk_gb=$(df -Pk . 2>/dev/null | awk 'NR==2 {print int($4/1024/1024)}')
if [ -n "${disk_gb:-}" ] && [ "$disk_gb" -ge 25 ]; then
  ok "${disk_gb} GB free disk space"
elif [ -n "${disk_gb:-}" ]; then
  warn "only ${disk_gb} GB free disk space; about 25 GB is recommended for images and volumes"
fi

# ---------------------------------------------------------------------------
section "Docker"
if have docker; then
  if docker info >/dev/null 2>&1; then
    ok "Docker daemon reachable"
  elif [ "$IS_WSL" -eq 1 ] && have powershell.exe && [ "$MODE" = "fix" ]; then
    if ask "Docker is not running. Start Docker Desktop now?"; then
      powershell.exe -NoProfile -Command \
        "Start-Process 'C:\\Program Files\\Docker\\Docker\\Docker Desktop.exe'" >/dev/null 2>&1 || true
      printf '  waiting for Docker'
      i=0
      while [ "$i" -lt 60 ]; do
        docker info >/dev/null 2>&1 && break
        printf '.'
        sleep 2
        i=$((i + 1))
      done
      printf '\n'
      if docker info >/dev/null 2>&1; then
        ok "Docker daemon reachable after starting Docker Desktop"
      else
        fail "Docker still not reachable. Open Docker Desktop and wait for 'Engine running', then retry."
      fi
    else
      fail "Docker daemon not reachable. Start Docker Desktop and enable WSL integration for this distro."
    fi
  else
    fail "Docker daemon not reachable. WSL: start Docker Desktop and enable WSL integration. Linux: sudo systemctl start docker, and add yourself to the docker group."
  fi

  if docker compose version >/dev/null 2>&1; then
    ok "$(docker compose version | head -1)"
  else
    fail "'docker compose' (v2) not found. Update Docker Desktop."
  fi

  if docker buildx version >/dev/null 2>&1; then
    ok "docker buildx available"
  else
    warn "docker buildx not found; some builds may fail"
  fi
else
  fail "docker command not found. WSL: install Docker Desktop and enable WSL integration. Linux: install Docker Engine and the compose plugin."
fi

# ---------------------------------------------------------------------------
section "WSL configuration"
if [ "$IS_WSL" -eq 1 ] && have powershell.exe; then
  if powershell.exe -NoProfile -Command \
    "if (Test-Path \$env:USERPROFILE\\.wslconfig) { exit 0 } else { exit 1 }" >/dev/null 2>&1; then
    ok ".wslconfig present"
    wsl_mem=$(powershell.exe -NoProfile -Command \
      "Select-String -Path \$env:USERPROFILE\\.wslconfig -Pattern '^memory=' | ForEach-Object { \$_.Line }" 2>/dev/null | tr -d '\r')
    if [ -n "$wsl_mem" ]; then
      ok ".wslconfig sets ${wsl_mem}"
    else
      warn ".wslconfig has no memory limit (vmmem can consume most of your RAM)"
    fi
  else
    warn ".wslconfig missing (Docker may use most of your RAM)"
    if ask "Create .wslconfig from Documentation/wslconfig.example?"; then
      src="Documentation/wslconfig.example"
      if [ -f "$src" ] && have wslpath; then
        if powershell.exe -NoProfile -Command \
          "Copy-Item -LiteralPath '$(wslpath -w "$PWD/$src")' -Destination \$env:USERPROFILE\\.wslconfig" >/dev/null 2>&1; then
          ok "created .wslconfig (run 'wsl --shutdown', then restart Docker Desktop)"
        else
          fail "could not create .wslconfig; copy Documentation/wslconfig.example manually"
        fi
      else
        fail "could not create .wslconfig automatically; copy Documentation/wslconfig.example to C:\\Users\\<you>\\.wslconfig"
      fi
    fi
  fi
else
  ok ".wslconfig is only relevant on Windows/WSL"
fi

# ---------------------------------------------------------------------------
section "Project files"
if [ -f .env ]; then
  ok ".env present"
else
  warn ".env missing. Dev runs on defaults; copy .env.example to .env to customise."
  if ask "Copy .env.example to .env now?"; then
    cp .env.example .env && ok "created .env from .env.example"
  fi
fi

for d in backend frontend; do
  if [ -f "$d/package-lock.json" ]; then
    ok "$d/package-lock.json present"
  else
    warn "$d/package-lock.json missing (needed for production builds)"
    if docker info >/dev/null 2>&1 && ask_manual "Generate $d/package-lock.json with Docker?"; then
      if docker run --rm --user "$(id -u):$(id -g)" -e HOME=/tmp \
        -v "$PWD/$d":/w -w /w node:20-alpine npm install --package-lock-only; then
        ok "created $d/package-lock.json"
      else
        fail "could not generate $d/package-lock.json"
      fi
    fi
  fi
done

not_exec=""
for f in scripts/*.sh; do
  [ -f "$f" ] || continue
  [ -x "$f" ] || not_exec="$not_exec $f"
done
if [ -z "$not_exec" ]; then
  ok "helper scripts are executable"
else
  warn "helper scripts are not executable:$not_exec"
  if ask "Run chmod +x scripts/*.sh?"; then
    chmod +x scripts/*.sh && ok "fixed executable bits"
  fi
fi

crlf_all=$(grep -rIl $'\r' --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=build --exclude-dir=coverage . 2>/dev/null)
if [ -z "$crlf_all" ]; then
  ok "no CRLF line endings"
else
  warn "CRLF line endings found (can break shell scripts and entrypoints):"
  printf '%s\n' "$crlf_all" | head -5 | sed 's/^/            /'
  if ask "Normalise line endings now?"; then
    while IFS= read -r f; do
      [ -n "$f" ] && sed -i 's/\r$//' "$f"
    done <<<"$crlf_all"
    ok "normalised CRLF line endings"
  fi
fi

if have docker && docker compose version >/dev/null 2>&1; then
  if [ -f docker-compose.dev.yml ] &&
    docker compose -f docker-compose.dev.yml config -q >/dev/null 2>&1; then
    ok "docker-compose.dev.yml is valid"
  elif [ -f docker-compose.dev.yml ]; then
    fail "docker-compose.dev.yml has errors. Run: docker compose -f docker-compose.dev.yml config"
  fi
fi

# ---------------------------------------------------------------------------
if [ "$CHECK_PORTS" -eq 1 ]; then
  section "Host ports"
  used_ports=""
  if [ "$IS_WSL" -eq 1 ] && have powershell.exe; then
    used_ports=$(powershell.exe -NoProfile -Command \
      "(Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue).LocalPort | Sort-Object -Unique" 2>/dev/null | tr -d '\r')
  elif have ss; then
    used_ports=$(ss -ltnH 2>/dev/null | awk '{print $4}' | sed 's/.*://' | sort -u)
  fi

  next_free() {
    p=$1
    n=0
    while [ "$n" -lt 100 ]; do
      printf '%s\n' "$used_ports" | grep -qx "$p" || {
        echo "$p"
        return 0
      }
      p=$((p + 1))
      n=$((n + 1))
    done
    echo "$p"
  }

  if [ -n "$used_ports" ]; then
    for pair in "FRONTEND_HOST_PORT:3000" "BACKEND_HOST_PORT:5000" "MYSQL_HOST_PORT:3306" \
      "REDIS_HOST_PORT:6379" "S3_HOST_PORT:9000" "S3_CONSOLE_HOST_PORT:9001" "MAILPIT_UI_HOST_PORT:8025"; do
      var=${pair%%:*}
      def=${pair##*:}
      port=$(getv "$var")
      port=${port:-$def}
      if printf '%s\n' "$used_ports" | grep -qx "$port"; then
        warn "port $port ($var) is already in use (is the stack already running? otherwise change $var in .env)"
        new_port=$(next_free "$((port + 1))")
        if ask_manual "Change $var to $new_port in .env now?"; then
          setv "$var" "$new_port"
          ok "set $var=$new_port in .env (backup: $backup)"
        fi
      else
        ok "port $port ($var) is free"
      fi
    done
  else
    warn "could not list listening ports; skipping port check"
  fi
fi

# ---------------------------------------------------------------------------
section "Git"
if [ -d .git ] && have git; then
  ok "git repository present"
  autocrlf=$(git config --get core.autocrlf 2>/dev/null || true)
  case "$autocrlf" in
    true | input) warn "core.autocrlf=$autocrlf can introduce CRLF. Recommended: git config core.autocrlf false" ;;
    *) ok "core.autocrlf is safe" ;;
  esac
  if [ -f .gitattributes ]; then
    ok ".gitattributes present"
  else
    warn ".gitattributes missing; line endings may differ between machines"
  fi
else
  warn "not a git repository; update/renormalise helpers will be limited"
fi

# ---------------------------------------------------------------------------
if [ "$JSON" -eq 1 ]; then
  printf '{"ok":%d,"warn":%d,"fail":%d,"results":[%s]}\n' \
    "$CNT_OK" "$CNT_WARN" "$CNT_FAIL" "$JRESULTS"
else
  echo
  if [ "$FAILED" -eq 0 ]; then
    echo "Looks good ($CNT_OK ok, $CNT_WARN warnings). Start with: ./scripts/dev.sh up"
  else
    echo "Fix the [FAIL] items above ($CNT_OK ok, $CNT_WARN warnings, $CNT_FAIL failed)."
  fi
fi

[ "$FAILED" -eq 0 ] || exit 1
