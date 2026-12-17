# Staging test site

A separate copy of VEKT for trying unreleased branches on a phone: https://vektclimb-staging.dailylab.workers.dev

It shares nothing with live: its own Worker (`vektclimb-staging`), D1 (`vektclimb-staging-db`) and KV
(`vektclimb-staging-blobs`), all on the Cloudflare free tier. No custom domain, no cron, no Plastic token
(no live sync), no R2. The config is `apps/worker/wrangler.staging.jsonc`; `npm run deploy` and
`npm run db:migrate:remote` still mean live, so never use them for staging.

## Signing in

`ENVIRONMENT` is `"staging"`, which turns on the test sign-in (`POST /api/auth/dev`) only when the
`STAGING_PASSCODE` Worker secret is set, and then only for `@vekt.test` emails with that passcode. Live
(`"production"`) is unchanged: the endpoint stays 404 there (`apps/worker/test/auth.test.ts`).

The sign-in screens show a "Test sign-in" picker: on `/` the climbers Casey and Alex plus Sam, on
`/setter` Sam (admin) and Jo (setter). The passcode is asked once and kept on the device.

Secrets on `vektclimb-staging` (set once, never in the repo):

    npx wrangler secret put BETTER_AUTH_SECRET --config wrangler.staging.jsonc
    npx wrangler secret put STAGING_PASSCODE --config wrangler.staging.jsonc

## Data

Test data only, never a copy of live. The seed came from a local D1 state (one gym, SST, with its climbs and
the test setters `sam.setter@vekt.test` and `jo.setter@vekt.test`):

    python3 -I tools/staging/seed-sql.py <local .sqlite> apps/worker/migrations > seed.sql
    cd apps/worker
    npx wrangler d1 migrations apply vektclimb-staging-db --remote --config wrangler.staging.jsonc
    npx wrangler d1 execute vektclimb-staging-db --remote --config wrangler.staging.jsonc --file seed.sql

The script refuses any account email outside `@vekt.test` and skips sessions, push and sign-in tables.

## Redeploying as branches move

From a worktree checked out on the local `staging` branch:

    tools/staging/deploy.sh                       # default branches
    tools/staging/deploy.sh claude/some-branch …  # or name them

It resets `staging` to `origin/main`, merges this setup branch and the named branches, runs typecheck and
tests, builds the web app, applies migrations to the staging D1 and deploys the staging Worker. `staging` is
throwaway: never push it, PR it or merge it into main. Fixes needed only once the branches are merged sit as one-commit local branches
`staging-fix/*` and are cherry-picked after the merges (now: `staging-fix/kaya-fixtures`, test fixtures on the
climber branch that lack `setAt` and `tags`; `staging-fix/setter-reports-game-off`, setter reports in
`apps/worker/src/setter/reports.ts` counting game-off sends, without which Comments & ratings reads zero with the
game off; `staging-fix/game-on-sst`, `GAME_OFF_GYMS` set to `"memorial,katy"` as on live, so the territory game is on
at Silver Street for the AI testers' climber runs). A merge conflict stops the script; resolve it on
`staging` only, never on the merged branches.
