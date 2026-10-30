#!/usr/bin/env bash
# Opens one issue per failure title (or comments on the open one), so a broken refresh notifies
# the repo owner instead of failing silently. Needs GH_TOKEN with issues: write, and RUN_URL.
set -euo pipefail
title="$1"
existing=$(gh issue list --repo "$GITHUB_REPOSITORY" --state open --search "\"$title\" in:title" --json number,title \
  --jq "map(select(.title == \"$title\")) | .[0].number // empty")
if [ -n "$existing" ]; then
  gh issue comment "$existing" --repo "$GITHUB_REPOSITORY" --body "Failed again: $RUN_URL"
else
  gh issue create --repo "$GITHUB_REPOSITORY" --title "$title" --body "Workflow run: $RUN_URL

Close this issue once the cause is fixed."
fi
