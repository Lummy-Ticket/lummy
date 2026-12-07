#!/usr/bin/env bash
# Sets the GitHub Actions secrets and variables the nightly deep check needs (.github/workflows/deep.yml,
# docs/ops/deep-check.md) from web/.env.local, without printing any value. Run it again after a key
# changes. Refuses a Xendit key that is not a test key.
#
#   bash ~/code/opertix/web/scripts/deep-secrets.sh
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

env_file=.env.local
if [ ! -f "$env_file" ]; then
  echo "No web/.env.local here; nothing set." >&2
  exit 1
fi
value() { grep -m1 "^$1=" "$env_file" | cut -d= -f2- | tr -d '\r\n'; }

for n in SUPABASE_SECRET_KEY XENDIT_SECRET_KEY XENDIT_WEBHOOK_TOKEN NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY; do
  if [ -z "$(value "$n")" ]; then
    echo "web/.env.local has no $n; nothing set." >&2
    exit 1
  fi
done
case "$(value XENDIT_SECRET_KEY)" in
  xnd_development_*) ;;
  *) echo "XENDIT_SECRET_KEY in web/.env.local is not a test key; nothing set." >&2; exit 1 ;;
esac

# Through stdin, so no value is on a command line.
for n in SUPABASE_SECRET_KEY XENDIT_SECRET_KEY XENDIT_WEBHOOK_TOKEN; do
  value "$n" | gh secret set "DEEP_$n"
done
for n in NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY; do
  value "$n" | gh variable set "$n"
done

echo
echo "Secrets (names only):"
gh secret list
echo "Variables:"
gh variable list | cut -f1
echo
echo "Done. The deep check runs tonight at 02:00 WIB, or now from Actions > Deep check > Run workflow."
