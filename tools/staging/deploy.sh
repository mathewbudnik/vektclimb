#!/usr/bin/env bash
# Rebuild the `staging` branch and deploy it to the staging test site (vektclimb-staging) only.
#
#   tools/staging/deploy.sh [branch ...]
#
# Run it from the worktree checked out on `staging` (e.g. .claude/worktrees/staging-build). It resets
# `staging` to origin/main, merges the staging setup branch and the given branches (default: the ones
# below), runs the tests, builds the web app and deploys with wrangler.staging.jsonc. `staging` is a
# throwaway branch: never push it, never PR it, never merge it into main. Live (vektclimb, vektclimb-db,
# vektclimb.com) is never touched: every wrangler call names the staging config.
set -euo pipefail

SETUP_BRANCH=claude/staging-site-b693cc
BRANCHES=("$@")
if [ ${#BRANCHES[@]} -eq 0 ]; then
  BRANCHES=(claude/setter-climb-feedback claude/kaya-climber-map-532c02)
fi

root=$(git rev-parse --show-toplevel)
cd "$root"
[ "$(git branch --show-current)" = staging ] || { echo "check out the staging branch first" >&2; exit 1; }
[ -z "$(git status --porcelain)" ] || { echo "working tree not clean" >&2; exit 1; }

git fetch origin
git reset --hard origin/main
for b in "$SETUP_BRANCH" "${BRANCHES[@]}"; do
  git merge --no-ff --no-edit "$b"
done
# Fixes that only make sense once the branches are merged (each a one-commit local branch staging-fix/*).
# Drop one when its branch catches up with main.
for f in $(git for-each-ref --format='%(refname:short)' 'refs/heads/staging-fix/'); do
  git cherry-pick "$f"
done

source ~/.nvm/nvm.sh && nvm use 24
npm ci --no-audit --no-fund
npm run typecheck
npm test

# The live deploy's build (root package.json "build:live", flags in tools/build-flags.sh) plus the territory-game switch,
# which only staging sets: staging shows the territory version, live the app as it was (apps/web/src/territoryGame.ts).
VITE_TERRITORY=1 npm run build:live
cd apps/worker
grep -q '"name": "vektclimb-staging"' wrangler.staging.jsonc || { echo "staging config missing" >&2; exit 1; }
npx wrangler d1 migrations apply vektclimb-staging-db --remote --config wrangler.staging.jsonc
npx wrangler deploy --config wrangler.staging.jsonc
echo "Deployed: https://vektclimb-staging.dailylab.workers.dev"
