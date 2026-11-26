# VEKT hardening loop

Owner-approved on 2026-11-26. It runs unattended until **09:00 Central (2026-11-26)**.

The loop closes the gap between what's built and a written bar (`bar.md`), one flow at a time. It fixes things that can be checked. It does **not** make taste or product calls. Those go to `decide.md` with a screenshot and a recommendation, and the owner answers them in a batch.

## Where it runs

- **Branch:** `loop/harden-2026-11-26`, in the worktree `.claude/worktrees/loop`. Never touch `pilot` or the main checkout.
- **Web:** `preview_start loop-web` serves http://localhost:5190. It proxies `/api` to the loop's own worker on 8797.
- **Worker:** `preview_start loop-worker`, which runs `wrangler dev --local`.
  - Local D1 only. You may run `wrangler d1 migrations apply --local` and load seeds from `apps/worker/seed/` into the **local** DB.
  - Remote D1 is forbidden.
- **e2e:** `npx playwright test <spec>` from the worktree root. It builds and previews on 4173.

## One lap

1. **Pick** the top open item in `backlog.md`.
2. **Reproduce** it in the browser pane the way a climber would: at 390 px, then desktop. Read the console. If you can't reproduce it, mark the item "can't reproduce", give the reason, and move on.
3. **Fix** it.
   - Small and mechanical: fix it yourself.
   - Otherwise: a Sonnet subagent writes the fix, with a brief naming the files, the bar line it fails, and what done looks like. Opus reviews the diff.
4. **Test**:
   - `npx tsc --noEmit -p apps/web` (and the worker or shared package if touched)
   - `npm test`
   - the flow's e2e spec
   - Add or adjust an e2e or unit test that pins the fix.
5. **Verify** by clicking through again in the browser, as a climber would. Save before and after screenshots to `docs/loop/shots/<nn>-<slug>-{before,after}-<390|desktop>.png`.
6. **Commit** only after it's verified. Add explicit paths, never `git add -A`. Write the message in the repo style, ending with the attribution line.
7. **Log** a line in `log.md`: item, what changed, commit, shots. Tick the item in `backlog.md`.
8. **Repeat.** When a flow has no open items left, re-run it against the full bar once. Anything new it turns up becomes backlog items. When the flow is clean, mark it done and move to the next flow.

## Park instead of guessing

Write the item into `decide.md`, with a screenshot, the options, and your recommendation, then skip it. Park when any of these apply:

- **It needs a taste or product call:** new UI or features, new mechanics, copy tone, colours, art or icons beyond Phosphor placeholders, or reward economy.
- **A fix has failed twice.** Revert it and log why.
- **It would touch a hard rule** in `CLAUDE.md`: deploy, push, merge, remote D1, Plastic GraphQL, Kaya, secrets.

## Stop

- **Stop at 09:00 Central.** The final lap must update `index.html` (the morning gallery: before and after per fix, plus the decide list) and write a summary at the top of `log.md`.
- **Never wait on the owner.** If blocked, park the item and continue.
