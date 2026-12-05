#!/usr/bin/env bash
# The nightly deep check (docs/ops/deep-check.md; Luthfi's OK of 6 Dec 2026 to write to production
# for it every night). Every check that writes to the database runs against a server built from
# this commit and pointed at the production database, with a throwaway demo key, pepper and an email
# folder (start-local.sh); then the beta journey runs on the live site itself; then deep-state.ts
# says what the run left. Each check deletes what it made; the end proves it.
#
#   bash web/scripts/deep-check.sh [--build] [--skip-checks] [--skip-journey]
#
# Needs web/.env.local (production's Supabase values and the Xendit TEST key and webhook token) and
# Chrome (CHROME, /opt/google/chrome/chrome by default). In GitHub Actions: .github/workflows/deep.yml.
# Never with live money: the journey stops unless QRIS is in test mode, and payments:check refuses a
# key that is not xnd_development_.
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

build="" checks=1 journey=1
for arg in "$@"; do
  case "$arg" in
    --build) build=--build ;;
    --skip-checks) checks=0 ;;
    --skip-journey) journey=0 ;;
    *) echo "Unknown argument: $arg" >&2; exit 2 ;;
  esac
done

export LUMMY_ENV=production
PORT=${DEEP_PORT:-3011}
SITE=${DEEP_SITE:-https://lummy.id}
OUT=${DEEP_OUT:-$(mktemp -d /tmp/deep-check.XXXXXX)}
mkdir -p "$OUT/emails"
STATE=$OUT/state.json
results=()
failed=0

# A check's own count, or one made from its PASS/LOLOS and FAIL/GAGAL lines (the older checks
# print theirs in Indonesian and end with "Semua cek ... lolos").
tally() {
  local own
  own=$(grep -E 'checks pass|nothing left|problem' "$1" | tail -n 1)
  if [ -n "$own" ]; then
    echo "$own"
  else
    echo "$(grep -cE '^(PASS|LOLOS) ' "$1") pass, $(grep -cE '^(FAIL|GAGAL) ' "$1") fail"
  fi
}

# One step: its output to its own log, a line in the summary, and the log's tail when it fails.
step() {
  local name=$1
  shift
  local started=$SECONDS
  echo "--- $name"
  if timeout 20m "$@" > "$OUT/$name.log" 2>&1; then
    results+=("PASS  $name ($((SECONDS - started)) s): $(tally "$OUT/$name.log")")
  else
    failed=$((failed + 1))
    results+=("FAIL  $name ($((SECONDS - started)) s): $(tally "$OUT/$name.log")")
    grep -E '^(FAIL|GAGAL|NOTE) ' "$OUT/$name.log" | head -n 20
    tail -n 15 "$OUT/$name.log"
  fi
}

echo "Deep check, logs in $OUT"
if ! npx tsx scripts/deep-state.ts save "$STATE" > "$OUT/snapshot.log" 2>&1; then
  cat "$OUT/snapshot.log"
  echo "No snapshot, so nothing else runs." >&2
  exit 1
fi
cat "$OUT/snapshot.log"

if [ "$checks" = 1 ]; then
  # The local server writes its emails to a folder (email:check reads them); no SMTP is set anyway.
  if EMAIL_TRANSPORT=file EMAIL_DIR="$OUT/emails" bash scripts/start-local.sh --port "$PORT" $build > "$OUT/server.log" 2>&1; then
    local_base="http://127.0.0.1:$PORT"
    demo_key=$(cat /tmp/lummy-local-key)
    # The order of the hand run of 5 Dec 2026. One at a time: several share the demo accounts.
    step auth env BASE="$local_base" DEMO_KEY="$demo_key" npm run --silent auth:check
    step orders env BASE="$local_base" DEMO_KEY="$demo_key" npm run --silent orders:check
    step listings env BASE="$local_base" DEMO_KEY="$demo_key" npm run --silent listings:check
    step tickets-flow env BASE="$local_base" DEMO_KEY="$demo_key" WRITE=1 npm run --silent tickets:flow
    step cancel env BASE="$local_base" DEMO_KEY="$demo_key" npm run --silent cancel:check
    step postpone env BASE="$local_base" DEMO_KEY="$demo_key" npm run --silent postpone:check
    step retention env BASE="$local_base" DEMO_KEY="$demo_key" npm run --silent retention:check
    step gate env BASE="$local_base" npm run --silent gate:check
    step payments env BASE="$local_base" npm run --silent payments:check
    step email env BASE="$local_base" EMAIL_DIR="$OUT/emails" npm run --silent email:check
    fuser -k -TERM -n tcp "$PORT" > /dev/null 2>&1 || true
  else
    failed=$((failed + 1))
    results+=("FAIL  server: the local check server did not start")
    tail -n 30 "$OUT/server.log"
  fi
fi

if [ "$journey" = 1 ]; then
  step journey env BASE="$SITE" npx tsx scripts/beta-journey.ts
fi

step leftovers npx tsx scripts/deep-state.ts finish "$STATE"
cat "$OUT/leftovers.log"

{
  echo
  echo "Deep check $(date -u +%Y-%m-%dT%H:%MZ), $SITE"
  printf '%s\n' "${results[@]}"
  echo
  [ "$failed" = 0 ] && echo "All steps pass." || echo "$failed step(s) failed. Logs: $OUT"
} | tee "$OUT/summary.txt"
if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
  { echo '```'; cat "$OUT/summary.txt"; echo; cat "$OUT/leftovers.log"; echo '```'; } >> "$GITHUB_STEP_SUMMARY"
fi
[ "$failed" = 0 ]
