#!/bin/zsh
# Daily data refresh: scrapes BMC from a local Indian-IP machine, commits the
# generated public/data snapshot, pushes it, and deploys production to Vercel.
set -euo pipefail

export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"

REPO="${MRM_REPO:-$HOME/.local/share/mrm-autorefresh}"
cd "$REPO"

if [[ -n "$(git status --porcelain -- public/data)" ]]; then
  echo "public/data has uncommitted changes; aborting" >&2
  exit 1
fi

git pull --ff-only origin main
npx tsx scripts/refresh-data.ts
git add public/data
git commit -m "chore(data): refresh $(date +%F) [local cron]"
git push origin main
npx vercel --prod --yes

echo "refresh + deploy complete: $(date)"
