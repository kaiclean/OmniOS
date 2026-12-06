#!/usr/bin/env bash
#
# Run OmniOS and every command-center module side by side, for local use.
#
#   ops/command-center/run-all.sh            # everything that is installed
#   ONLY="commerce vault" ops/command-center/run-all.sh
#
# Expects the sibling repos next to this one (override with OMNI_REPOS_DIR).
# Each service is skipped, with a reason, when its repo or dependencies are
# missing — OmniOS then shows that module as "offline" with demo data, which is
# exactly the state the command center is built to survive.
#
# One throwaway bearer token is generated per run and handed to both sides of
# every adapter (OMNIGRAM_API_TOKEN / OPERATOR_BOOTSTRAP_TOKEN /
# OMNICLAW_API_TOKEN on the service, OMNIOS_*_TOKEN on OmniOS). It lives only
# in this process's environment. Set OMNI_LOCAL_TOKEN to pin one.
#
# Ports: OmniOS 3000 · OmniDash 3100 · omnigram-brain 3200 · Etsy Autopilot 4317
#        · HermesClaw 8765. OmniDash and omnigram-brain both default to 3000,
#        which is why they are moved here.

set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OMNIOS_DIR="$(cd "$HERE/../.." && pwd)"
REPOS="${OMNI_REPOS_DIR:-$(cd "$OMNIOS_DIR/.." && pwd)}"
LOGS="${OMNI_LOG_DIR:-${TMPDIR:-/tmp}/omni-command-center}"
TOKEN="${OMNI_LOCAL_TOKEN:-$(openssl rand -hex 24)}"
ONLY="${ONLY:-commerce agents reels vault}"
mkdir -p "$LOGS"

PIDS=()
cleanup() {
  for pid in "${PIDS[@]:-}"; do [ -n "$pid" ] && kill "$pid" 2>/dev/null || true; done
}
trap cleanup EXIT INT TERM

wants() { [[ " $ONLY " == *" $1 "* ]]; }

# start <module> <dir> <command...>   (env is passed by the caller via `env`)
start() {
  local name="$1" dir="$2"
  shift 2
  echo "→ $name  (log: $LOGS/$name.log)"
  (cd "$dir" && exec "$@") >"$LOGS/$name.log" 2>&1 &
  PIDS+=("$!")
}

OMNIOS_ENV=()

if wants commerce; then
  dir="$REPOS/etsy-autopilot-pipeline-mobile"
  if [ -d "$dir/node_modules" ]; then
    start commerce "$dir" env OMNIGRAM_API_TOKEN="$TOKEN" npm run dev
    OMNIOS_ENV+=(OMNIOS_COMMERCE_URL=http://127.0.0.1:4317 OMNIOS_COMMERCE_TOKEN="$TOKEN")
  else
    echo "· commerce skipped — run npm install in $dir"
  fi
fi

if wants agents; then
  dir="$REPOS/OmniDash"
  if [ -d "$dir/node_modules" ]; then
    start agents "$dir" env PORT=3100 BIND_HOST=127.0.0.1 \
      OPERATOR_BOOTSTRAP_TOKEN="$TOKEN" ALLOW_BOOTSTRAP_BEARER_AUTH=true \
      SESSION_SIGNING_SECRET="$(openssl rand -hex 32)" \
      OMNIDASH_AUTONOMOUS_LOOP=false npm run dev
    OMNIOS_ENV+=(OMNIOS_AGENTS_URL=http://127.0.0.1:3100 OMNIOS_AGENTS_TOKEN="$TOKEN")
  else
    echo "· agents skipped — run npm install in $dir"
  fi
fi

if wants reels; then
  dir="$REPOS/HermesClaw/omniclaw"
  if [ -x "$dir/.venv/bin/omniclaw" ]; then
    start reels "$dir" env OMNICLAW_HOST=127.0.0.1 OMNICLAW_PORT=8765 \
      OMNICLAW_API_TOKEN="$TOKEN" OMNICLAW_DATA_DIR="$LOGS/hermes-data" \
      .venv/bin/omniclaw serve
    OMNIOS_ENV+=(OMNIOS_REELS_URL=http://127.0.0.1:8765 OMNIOS_REELS_TOKEN="$TOKEN")
  else
    echo "· reels skipped — python3 -m venv .venv && .venv/bin/pip install -e . in $dir"
  fi
fi

if wants vault; then
  dir="$REPOS/omnigram-brain"
  if [ -d "$dir/node_modules" ]; then
    start vault "$dir" env OMNIGRAM_API_TOKEN="$TOKEN" \
      DASHBOARD_PASSWORD="${VAULT_DASHBOARD_PASSWORD:-dev}" SESSION_SECRET="$(openssl rand -hex 32)" \
      npx next dev -p 3200
    OMNIOS_ENV+=(OMNIOS_VAULT_URL=http://127.0.0.1:3200 OMNIOS_VAULT_TOKEN="$TOKEN")
  else
    echo "· vault skipped — run npm install in $dir"
  fi
fi

if [ -n "${OMNIOS_PORTFOLIO_URL:-}" ]; then OMNIOS_ENV+=(OMNIOS_PORTFOLIO_URL="$OMNIOS_PORTFOLIO_URL"); fi

# Sibling dev servers compile a route on first hit; give them longer than the
# 1.5 s production default before calling them offline.
OMNIOS_ENV+=(OMNIOS_MODULE_TIMEOUT_MS="${OMNIOS_MODULE_TIMEOUT_MS:-5000}")

echo "→ omnios  http://localhost:3000/command-center"
cd "$OMNIOS_DIR"
env "${OMNIOS_ENV[@]}" npm run dev
