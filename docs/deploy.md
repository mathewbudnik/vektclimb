# Deploying live, and rolling back

`npm run deploy` (repo root) ships whatever is checked out. It checks nothing before or after, so do these by hand.
Deploying still needs the owner's yes (CLAUDE.md).

## Before

    git fetch origin && git status                                       # on main, clean, up to date with origin/main
    cd apps/worker && npx wrangler d1 migrations list vektclimb-db --remote   # must list nothing still to apply

If a migration is listed, apply it first (`npm run db:migrate:remote`, also needs the owner's yes): the new
code may query columns that are not there yet.

## After

Open https://vektclimb.com/api/health: it should answer `{"ok":true,...}`. Note the version id wrangler printed.

## Roll back

    cd apps/worker
    npx wrangler deployments list                      # the last 10 deploys and their version ids
    npx wrangler rollback <version-id> -m "why"        # no id: goes back to the previous full deploy

A rollback only swaps the Worker code (and the web app it serves). It never undoes a D1 migration or any data
written since. If the bad deploy came with a migration, the old code must still work against the new schema, or
the fix has to go forward instead.
