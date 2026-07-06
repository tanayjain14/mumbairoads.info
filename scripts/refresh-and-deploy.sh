#!/bin/zsh
# Daily data refresh: scrapes BMC from a local Indian-IP machine, commits the
# generated public/data snapshot, pushes it, and deploys production to Vercel.
set -euo pipefail

export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"

notify_failure() {
  osascript -e 'display notification "Mumbai Roads refresh failed — check launchd logs" with title "MRM refresh"' >/dev/null 2>&1 || true
}

trap 'notify_failure' ERR

REPO="${MRM_REPO:-$HOME/.local/share/mrm-autorefresh}"
cd "$REPO"

DATA_OUTPUTS=(
  public/data/roads.geojson
  public/data/projects.json
  public/data/meta.json
  public/data/tenders-active.json
)

if [[ -n "$(git status --porcelain -- "${DATA_OUTPUTS[@]}")" ]]; then
  echo "generated data outputs have uncommitted changes; aborting" >&2
  notify_failure
  exit 1
fi

git pull --ff-only origin main

lockfile_blob="$(git rev-parse HEAD:package-lock.json)"
stamp="node_modules/.mrm-lockfile-blob"
if [[ ! -f "$stamp" || "$(cat "$stamp")" != "$lockfile_blob" ]]; then
  echo "lockfile changed since last install; running npm ci"
  npm ci --no-audit --no-fund
  printf '%s\n' "$lockfile_blob" > "$stamp"
fi

if [[ -n "$(git status --porcelain -- "${DATA_OUTPUTS[@]}")" ]]; then
  echo "generated data outputs have uncommitted changes after pull; aborting" >&2
  notify_failure
  exit 1
fi

npx tsx scripts/refresh-data.ts

if ! npx tsx scripts/refresh-tenders.ts; then
  echo "active tenders refresh failed; continuing with BMC road-data deploy" >&2
  notify_failure
fi

git add -- "${DATA_OUTPUTS[@]}"
git commit -m "chore(data): refresh $(date +%F) [local cron]"
for attempt in 1 2 3; do
  if git push origin main; then
    break
  fi

  if [[ "$attempt" -eq 3 ]]; then
    false
  fi

  echo "push failed; retrying in 30s (attempt $attempt/3)"
  sleep 30
done
npx --no-install vercel --prod --yes

echo "refresh + deploy complete: $(date)"
