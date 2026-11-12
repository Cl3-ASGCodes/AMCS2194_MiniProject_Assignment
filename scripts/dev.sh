#!/usr/bin/env bash
# Helper for the dev stack. Run from WSL:  ./scripts/dev.sh <command>
set -euo pipefail
cd "$(dirname "$0")/.."
F="docker compose -f docker-compose.dev.yml"

case "${1:-help}" in
  up)      $F up --build "${@:2}" ;;
  upd)     $F up --build -d ;;
  down)    $F down ;;
  logs)    $F logs -f "${@:2}" ;;
  sh)      $F exec "${2:-backend}" sh ;;
  ps)      $F ps ;;
  rebuild) $F up --build -V ;;            # after editing package.json (renews node_modules volumes)
  stripe)  $F --profile stripe up --build ;;
  reset)
    read -rp "Delete ALL dev data (MySQL, S3 bucket, Redis)? [y/N] " a
    if [ "$a" = "y" ] || [ "$a" = "Y" ]; then $F down -v; else echo "Cancelled."; fi ;;
  doctor)  ./scripts/wsl-doctor.sh ;;
  *)
    cat <<USAGE
Usage: ./scripts/dev.sh <command>
  up        build and start (foreground)       upd      build and start (background)
  down      stop                               logs     follow logs  (e.g. logs backend)
  sh        shell in a service (default: backend)
  rebuild   restart with fresh node_modules volumes (after package.json changes)
  stripe    start with the Stripe CLI webhook forwarder
  reset     stop and DELETE all dev data volumes
  doctor    check your WSL2 / Docker Desktop environment
USAGE
    ;;
esac
