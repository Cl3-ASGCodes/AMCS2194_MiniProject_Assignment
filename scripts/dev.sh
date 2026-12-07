#!/usr/bin/env bash
# Helper for the dev stack. Run from WSL:  ./scripts/dev.sh <command>
set -euo pipefail
cd "$(dirname "$0")/.."

usage() {
  cat <<'USAGE'
Usage: ./scripts/dev.sh <command> [args]

Lifecycle
  up [svc...]        build and start (foreground)
  upd                build and start (background)
  down [svc...]      stop and remove containers
  start [svc...]     start existing stopped containers (no rebuild)
  stop [svc...]      stop containers, keep them
  restart [svc...]   restart containers
  status             show container status (alias: ps)
  health             check the frontend and API health endpoints

Inspect
  logs [svc] [--tail N] [--no-follow]   follow logs, or print the last N lines
  sh [svc]           open a shell in a container (default: backend)
  config [svc...]    validate and print the resolved compose config
  images             list the images used by the stack
  stats [svc...]     live resource usage (Ctrl+C to exit)

Maintenance
  rebuild            recreate with fresh node_modules volumes
  build [svc...]     build the images
  pull               pull the service images
  clean              remove containers and prune unused images/build cache
  update             git pull --ff-only, then rebuild in the background
  open [web|api|mail|s3|all]   open a service URL in your browser
  reset              stop and DELETE all dev data volumes
  db-reset           wipe and reseed only the dev database using MySQL root credentials
  stripe             start with the Stripe CLI webhook forwarder
  doctor             check your WSL2 / Docker Desktop environment

Examples
  ./scripts/dev.sh logs backend --tail 100 --no-follow
  ./scripts/dev.sh restart worker
  ./scripts/dev.sh open mail
USAGE
}

die() {
  printf 'error: %s\n' "$1" >&2
  exit 2
}

confirm() {
  printf '%s [y/N] ' "$1"
  read -r reply || reply=""
  case "$reply" in
    y | Y | yes | YES) return 0 ;;
    *) return 1 ;;
  esac
}

getv() {
  grep -E "^$1=" .env 2>/dev/null | tail -1 | cut -d= -f2- |
    sed 's/[[:space:]]*#.*//' | tr -d '[:space:]'
}

compose() { docker compose -f docker-compose.dev.yml "$@"; }

open_url() {
  url=$1
  if command -v wslview >/dev/null 2>&1; then
    wslview "$url" >/dev/null 2>&1 || true
  elif command -v explorer.exe >/dev/null 2>&1; then
    explorer.exe "$url" >/dev/null 2>&1 || true
  elif command -v xdg-open >/dev/null 2>&1; then
    xdg-open "$url" >/dev/null 2>&1 &
  elif command -v open >/dev/null 2>&1; then
    open "$url"
  else
    printf '%s\n' "$url"
  fi
}

cmd_logs() {
  svc=""
  tail=""
  follow=1
  while [ $# -gt 0 ]; do
    case "$1" in
      --tail|-n)
        [ $# -ge 2 ] || die "$1 needs a value"
        tail=$2
        shift 2
        ;;
      --no-follow)
        follow=0
        shift
        ;;
      -*)
        die "unknown logs option: $1"
        ;;
      *)
        [ -z "$svc" ] || die "logs accepts at most one service name"
        svc=$1
        shift
        ;;
    esac
  done

  args=(logs)
  [ -n "$tail" ] && args+=(--tail "$tail")
  if [ "$follow" -eq 1 ]; then
    args+=(-f)
  elif [ -z "$tail" ]; then
    args+=(--tail 100)
  fi
  [ -n "$svc" ] && args+=("$svc")
  compose "${args[@]}"
}

cmd_health() {
  if ! command -v curl >/dev/null 2>&1; then
    die "curl is required for the health check"
  fi
  web_port=$(getv FRONTEND_HOST_PORT)
  web_port=${web_port:-3000}
  api_port=$(getv BACKEND_HOST_PORT)
  api_port=${api_port:-5000}

  rc=0
  check() {
    name=$1
    url=$2
    if curl -fsS --max-time 5 -o /dev/null "$url"; then
      printf '  [ ok ]  %s %s\n' "$name" "$url"
    else
      printf '  [FAIL]  %s %s\n' "$name" "$url"
      rc=1
    fi
  }
  check "frontend" "http://localhost:${web_port}/"
  check "api" "http://localhost:${api_port}/health"

  if [ "$rc" -ne 0 ]; then
    printf '\nIs the stack running? Try: ./scripts/dev.sh status\n'
  fi
  return "$rc"
}

cmd_stats() {
  command -v docker >/dev/null 2>&1 || die "docker is required"
  ids=()
  while IFS= read -r id; do
    [ -n "$id" ] && ids+=("$id")
  done < <(compose ps -q)
  [ "${#ids[@]}" -gt 0 ] || die "no running containers"
  docker stats "$@" "${ids[@]}"
}

cmd_open() {
  web_port=$(getv FRONTEND_HOST_PORT)
  web_port=${web_port:-3000}
  api_port=$(getv BACKEND_HOST_PORT)
  api_port=${api_port:-5000}
  mail_port=$(getv MAILPIT_UI_HOST_PORT)
  mail_port=${mail_port:-8025}
  s3_port=$(getv S3_CONSOLE_HOST_PORT)
  s3_port=${s3_port:-9001}

  target=${1:-web}
  case "$target" in
    web) open_url "http://localhost:${web_port}/" ;;
    api) open_url "http://localhost:${api_port}/health" ;;
    mail) open_url "http://localhost:${mail_port}/" ;;
    s3) open_url "http://localhost:${s3_port}/" ;;
    all)
      open_url "http://localhost:${web_port}/"
      open_url "http://localhost:${api_port}/health"
      open_url "http://localhost:${mail_port}/"
      open_url "http://localhost:${s3_port}/"
      ;;
    *)
      die "unknown open target: $target (use web, api, mail, s3 or all)"
      ;;
  esac
}

cmd_clean() {
  confirm "Remove the dev containers and prune unused images/build cache? Data volumes are kept." || {
    echo "Cancelled."
    return 0
  }
  compose down --remove-orphans
  docker image prune -f
  docker builder prune -f
  echo "Containers and build cache cleaned. Data volumes were kept; use 'reset' to delete them."
}

cmd_update() {
  [ -d .git ] || die "not a git repository"
  command -v git >/dev/null 2>&1 || die "git is required"
  if [ -n "$(git status --porcelain)" ]; then
    die "working tree has changes; commit or stash them before updating"
  fi
  confirm "Run 'git pull --ff-only' and rebuild the stack in the background?" || {
    echo "Cancelled."
    return 0
  }
  git pull --ff-only
  compose up --build -d
  echo "Updated. Follow the logs with: ./scripts/dev.sh logs"
}

cmd_db_reset() {
  local db_name db_user root_password
  db_name="${MYSQL_DATABASE:-$(getv MYSQL_DATABASE)}"
  db_user="${DB_ROOT_USER:-root}"
  root_password="${MYSQL_ROOT_PASSWORD:-$(getv MYSQL_ROOT_PASSWORD)}"
  [ -n "$db_name" ] || die "MYSQL_DATABASE is required"
  [ -n "$root_password" ] || die "MYSQL_ROOT_PASSWORD is required"
  if confirm "Wipe and reseed database $db_name using MySQL root credentials?"; then
    compose exec \
      -e DB_NAME="$db_name" \
      -e DB_USER="$db_user" \
      -e DB_PASSWORD="$root_password" \
      backend npm run db:reset -- --confirm="$db_name"
  else
    echo "Cancelled."
  fi
}

case "${1:-help}" in
  up) compose up --build "${@:2}" ;;
  upd) compose up --build -d ;;
  down) compose down "${@:2}" ;;
  start) compose start "${@:2}" ;;
  stop) compose stop "${@:2}" ;;
  restart) compose restart "${@:2}" ;;
  status | ps) compose ps ;;
  health) cmd_health ;;
  logs) shift; cmd_logs "$@" ;;
  sh) compose exec "${2:-backend}" sh ;;
  config) compose config "${@:2}" ;;
  images) compose images ;;
  stats) shift; cmd_stats "$@" ;;
  rebuild) compose up --build -V ;;
  build) compose build "${@:2}" ;;
  pull) compose pull --ignore-buildable "${@:2}" ;;
  clean) cmd_clean ;;
  update) cmd_update ;;
  open) shift; cmd_open "$@" ;;
  stripe) compose --profile stripe up --build ;;
  reset)
    if confirm "Delete ALL dev data (MySQL, S3 bucket, Redis)?"; then
      compose down -v
    else
      echo "Cancelled."
    fi
    ;;
  db-reset) cmd_db_reset ;;
  doctor) shift; ./scripts/wsl-doctor.sh "$@" ;;
  help | -h | --help) usage ;;
  *)
    usage
    exit 2
    ;;
esac
