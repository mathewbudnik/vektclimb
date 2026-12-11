# Build audit, 2026-12-09

Two local branches, audited read only against `origin/main` at `0863f502`.

| Branch | Tip audited | What it adds |
|---|---|---|
| `claude/setter-plastic-finish-2f16f1` | `84ba715a` | Gym tags (Tags screen, `setter_tags` table, migration 0056) and tag mode on the wall screen |
| `claude/kaya-climber-map-532c02` | `35f5aba5` | Kaya rebuild map spec, K1 (switch the territory game off per gym) |

The climber branch moved on while this audit ran: `9ca9b3a2` and `0b234c53` (K2) landed after `35f5aba5`. I read their diff. Findings K2 already fixes are marked **fixed in K2**; the rest still stand on the current tip.

## How it was checked

- `npm run typecheck`: passes on both branches.
- Tests, `--maxWorkers=2`, all passing:

  | Branch | web | worker | packages |
  |---|---|---|---|
  | setter | 1415 (128 files) | 1608 (103 files) | 222 + 45 + 249 |
  | climber | 1391 (129 files) | 1592 (102 files) | 222 + 45 + 245 |

- No `package.json` or lockfile changes on either branch, so no dependency changes to check.
- Each branch ran locally in its own worktree with a copy of the local D1 state. Setter: the Tags screen, adding a tag, a duplicate name, tag mode with taps, a tap with the network cut, at 390 px and desktop. Climber: SST with `GAME_OFF_GYMS=sst`, onboarding, map, wall sheet, logging a send, Sessions, You, `/stack`, at 390 px and desktop. No console errors on either.
- Second opinion from Neon: `agy -p … --mode plan` with read-only shell tools. agy lists no model called "Neon", so the run used its default, `gemini-4-hydrogen-high`. Each finding below says whether Neon also found it, only Neon found it, or only I did. I checked every Neon finding in the code before listing it.

Screenshots are in [`2026-12-09-build-audit/`](2026-12-09-build-audit/).

---

## Setter branch: gym tags and tag mode

### S1. Tag taps leave the wall cache stale, so the next status change can be refused
**Neon also found.**
`apps/web/src/setter/WallScreen.tsx:538` builds the status change from the cached climb: `statusEdit(c, status, …)` (`entry.ts:22` spreads `editOf(climb)`, which carries that climb's `version` and `tags`). A tag-mode tap saves to the server but doesn't update the `['setter','wall',…]` cache, so until the 10 s poll lands, a status change sends the old version (409) or, if the server accepted it, would put the old tag list back.
**Fix:** write each tap's response (it returns the updated climb) into the wall query with `setQueryData`, and only then let `settle` drop the pending entry.

### S2. A failed tap reverts with the error far off screen
**Neon also found the silent revert; the off-screen error is mine.**
`WallScreen.tsx:212/226/243` set `error`, but the error line renders at the top of the wall page. In tag mode the setter is scrolled down the climb list; with the network cut, the chip flipped back and the message sat about 1300 px above the viewport. Nothing on screen said the tap failed.
Screenshot: [setter-tag-mode-failed-tap-390.jpg](2026-12-09-build-audit/setter-tag-mode-failed-tap-390.jpg)
**Fix:** show the failure in the sticky tag-mode bar (it is already on screen), naming the climb: "Couldn't save League Boulder on V4 Hummingbird 7. Tap it again."

### S3. Tag taps don't use the offline queue
**Mine only.**
Status changes go through `sendOrQueue` (track B) so they survive no signal. Tag taps call the API directly and are lost offline, which is the common case at the back of a gym.
**Fix:** send taps through `sendOrQueue` like status changes, keeping the pending chip lit while queued.

### S4. CSV exports write raw `tag-<uuid>` keys
**Neon only (confirmed).**
`apps/worker/src/setter/exports.ts:95` (`list(strings(r.tags_json))`) and `:150` (`${t} ${n}`) print stored keys. Built-ins come out as skill ids, gym tags as `tag-3f2a…`.
**Fix:** load the gym's tags once per export and map keys to names, the same way `tagName` does on the web.

### S5. Gym tag names show as "Gym tag" when the tag list hasn't loaded or failed
**Neon also found.**
`apps/web/src/setter/tags.ts:10` falls back to "Gym tag" for any `tag-` key it can't find, and every caller uses `useGymTags(slug).data ?? []` with `retry: false`. One failed load means every gym tag on the wall reads "Gym tag". `CardsScreen.tsx:143/181` can print that on physical cards.
**Fix:** give `useGymTags` the normal retry, and have Cards wait for tags (disable Print until loaded). Also return the key rather than `""` from `tagName` when a key has no hyphen.

### S6. Bulk tag doesn't dedupe or cap
**Neon only (confirmed).**
`apps/worker/src/setter/climbs.ts:147`: `next = [...kept, ...b.add.filter(t => !kept.includes(t))]` doesn't dedupe within `b.add`, and nothing caps the count (the single-climb route caps at 30).
**Fix:** `[...new Set([...kept, ...b.add])]`, then reject over 30 the same way the single-climb route does.

### S7. Two setters can create the same tag name
**Neon also found.**
`apps/worker/src/setter/tags.ts:35` `nameTaken` reads, then the insert runs. No unique index backs it.
**Fix:** in 0056 (not yet applied anywhere but locally): `CREATE UNIQUE INDEX … ON setter_tags (gym_id, lower(name)) WHERE retired_at IS NULL`, and map the constraint error to the existing "already have a tag called" message.

### S8. Remove can stay stuck on "busy"
**Neon only (confirmed).**
In `TagsScreen.tsx` the remove/edit flows refetch the tag list after the write and wait on it. If that refetch fails, the button stays busy although the write went through.
**Fix:** set the cache from the POST/PUT/DELETE response (all three return the tag), then invalidate without awaiting.

### S9. Tag badge contrast is below 3:1 for yellow and orange
**Neon also found.**
`TagBadge.tsx` draws a white icon on `tag.color`. White on `#d9a400` is 2.27:1; on `#e07b24` (every Grip built-in) 2.99:1. DESIGN.md asks for 3:1 on icons. The free colour input also allows white.
Screenshot: [setter-tags-390.jpg](2026-12-09-build-audit/setter-tags-390.jpg)
**Fix:** pick the icon colour by luminance (dark icon on light fills), or darken the two preset swatches. Refuse colours whose white contrast is under 3:1, or flip to the dark icon.

### S10. Icon and colour buttons have the wrong or unhelpful labels
**Mine only.**
`TagsScreen.tsx:79` labels icons from Font Awesome names and only replaces the first hyphen: a screen reader hears "Icon hand lizard", "hand spock", "dove", "bomb" while the glyphs are a heart-hand, thumbs-up, leaf and fire. `:61` labels swatches with hex ("Colour #d14343").
Screenshot: [setter-new-tag-form-390.jpg](2026-12-09-build-audit/setter-new-tag-form-390.jpg)
**Fix:** a name per icon and per swatch in the picker data ("Fire", "Leaf"; "Red", "Yellow"), used for `aria-label`.

### S11. Select mode drops pending tag taps
**Neon also found.**
`WallScreen.tsx:335` (select button) and `:196` call `setTagMode(null)` instead of `leaveTagMode()`, so taps still in flight lose their pending state and the chips can flicker back until the poll.
**Fix:** call `leaveTagMode()` in both places.

### S12. In tag mode, "Pick a tag first" checkboxes do nothing and the 3D map ignores taps
**Neon found the checkboxes; the map is mine.**
Before a tag is picked, each card shows a checkbox labelled "Pick a tag first" (`zone/tagMode.ts:33`) that does nothing when tapped. The 3D map's `onSelect` is a no-op in tag mode, so tapping a climb on the map does nothing either.
**Fix:** hide the checkboxes until a tag is picked. On the map, either tag the tapped climb or scroll its card into view.

### S13. Chips row scrolls sideways on desktop
**Mine only.**
`StyleChips.tsx` uses a horizontal scroll row. On desktop there is room to wrap, but it shows a scrollbar and hides tags past the edge.
Screenshot: [setter-tag-mode-desktop.jpg](2026-12-09-build-audit/setter-tag-mode-desktop.jpg)
**Fix:** `flex-wrap` from `lg:` up; keep the scroll row on phones.

### S14. Any gym load failure says "You don't have access to this gym."
**Neon also found.**
`TagsScreen.tsx:154` shows the access message for every error, including a dropped connection.
**Fix:** check the error type: 403 shows the access line, anything else "Couldn't load this gym. Check your connection and try again." with a retry button.

### S15. Smaller items
- `apps/worker/src/setter/tags.ts:26/54` runs `ensureBuiltins` (an insert check) on every tag GET. Run it once when a gym's tags are first read, or in the migration. *Mine only.*
- Dead code: `packages/shared/src/setter.ts:26` `const Tag` and `SETTER_TAGS` are now used only by tests and each other; `TagsTab.tsx:6` `GROUP_NAME` is shadowed; `SetterTagSchema` isn't used at runtime. Check `TakeSchema`/`ClimbStyleSchema` before deleting `Tag`. *Neon also found.*
- Deploy order: migration 0056 must be applied remotely before the worker deploy. It sorts before 0057 (already on main), which is fine for D1 but worth a line in the PR.
- Docs read plainly. The plan file keeps the template "REQUIRED SUB-SKILL" header, which is the only boilerplate.

What's good: copy in the UI is plain and specific ("Pick a tag, then tap the climbs that have it.", "N climbs have it"), no "due" wording, pill buttons, Remix Line icons, Chivo weights within 600, indigo kept to the selected chip. Tags stay out of the climber mirror (`isBuiltinKey` in `mirror.ts` and `publish.ts`), which is the right call.

---

## Climber branch: K1 game switch

### C1. Game-off sends vanish from grade, records, feed and milestones
**Neon also found. Partly fixed in K2.**
A send at a game-off gym is stored with `counts_for_territory = 0`, and these queries filter on `counts_for_territory = 1`, so the climbing record ignores it:
- `apps/worker/src/grade.ts:13`: **fixed in K2**
- `apps/worker/src/routes/me.ts:235` (Hardest, titles, DNA cap): **fixed in K2**
- `apps/worker/src/routes/feed/sessions.ts:21`: still open
- `apps/worker/src/routes/feed/milestones.ts:45`: still open
- `sessionDetail.ts` and `sessionGroups.ts:35` (shared session links): still open

Screenshot: [climber-sessions-not-scored-390.jpg](2026-12-09-build-audit/climber-sessions-not-scored-390.jpg)
**Fix:** use K2's `(counts_for_territory = 1 OR reason = 'game_off')` in the remaining four, or add a separate `counts_as_send` meaning and query that.

### C2. A send made while the game is off blocks its XP later
**Neon also found.**
`apps/worker/src/routes/log.ts:258` builds `xpGiven` from every earlier unique send, and `:362` still adds the climb while the game is off. If the gym turns the game back on, that climb never pays XP. `player_tiers` (`:408`) is still upserted at a game-off gym.
**Fix:** build `xpGiven` from rows that actually paid XP (exclude `reason = 'game_off'`), and skip the tier upsert when the game is off.

### C3. The game still shows in onboarding, the map and the wall sheet
**Mine only. Map and wall sheet fixed in K2; onboarding still open.**
At SST with the game off, onboarding still teaches "Take walls" (`screens/Onboarding.tsx:40`) and "Your name shows on walls you hold" (`:388`). The map showed "Crown open · 1 send takes a wall" and bounty bolts; the wall sheet said "Open. One send takes it." directly after a send was saved. K2 reworks the map, gym sheet and wall sheet for game-off gyms.
Screenshots: [climber-onboarding-take-walls-390.jpg](2026-12-09-build-audit/climber-onboarding-take-walls-390.jpg), [climber-map-game-off-390.jpg](2026-12-09-build-audit/climber-map-game-off-390.jpg), [climber-wall-sheet-after-log-390.jpg](2026-12-09-build-audit/climber-wall-sheet-after-log-390.jpg)
**Fix:** branch the onboarding step and the lede on `useGameOn()`. Re-check the K2 map at 390 px once it settles. The private-session note "Walls you take still show your name." (`SessionsSection.tsx:60`, `SessionCard.tsx:29`) needs the same branch.

### C4. While the gym loads, the game shows and then disappears
**Neon also found.**
`useGameOn()` returns `true` until the payload arrives, so the Divisions tab and XP rows flash, and `/stack` mounts `DivisionsBoard` before redirecting (`screens/Stack.tsx`).
**Fix:** return `undefined` while loading; TabBar and Profile render a neutral state (no Divisions tab, no XP rows), Stack renders nothing until known.

### C5. Every visit to You refetched the whole gym payload
**Mine; Neon found the missing retry. Fixed in K2.**
At `35f5aba5`, `useGameOn` dropped the map's `retry: noRetryIfMissing` and used staleTime 0, refetching about 18 KB (and running `ensureBounties` writes) on each You visit. K2's `useGameOn.ts` adds the retry rule and `staleTime: 60_000`.

### C6. Bounties are still created at game-off gyms
**Neon also found.**
`apps/worker/src/routes/gym.ts:324` calls `ensureBounties` regardless of the switch. The spec says bounties are skipped.
**Fix:** `if (gameOn(c.env, gym.slug)) await ensureBounties(…)`.

### C7. "1 not scored" on every game-off session
**Mine only. Fixed in K2.**
At `35f5aba5` every game-off send counted as "not scored", reading like a failure. K2 excludes `game_off` from that count in `SessionsSection.tsx`.

### C8. You hides the game by the selected gym, while XP and level are global
**Mine only. A design question, not a bug.**
`Profile.tsx` hides level, Total XP, Divisions, Trophies and Your ink when the *currently picked* gym has the game off. A climber who earned XP at Memorial and then picks SST sees their level vanish, and it comes back when they switch.
**Owner call:** hide only gym-scoped rows (Divisions, the gym's ink), keep global level and XP; or keep the current rule and say so in the spec.

### C9. Old clients and the new log reason
**Mine only.**
`packages/shared/src/api.ts` adds `game_off` to `LOG_REASONS`. An older web build parsing a log response with that reason may fail its zod parse.
**Fix:** deploy the web with the worker before setting `GAME_OFF_GYMS` on any gym, and note it in the PR.

### C10. Spec says migration, code uses an env var
**Mine only.**
The kaya-rebuild-map spec lists K1 as "(migration, default on)"; the code reads `GAME_OFF_GYMS` from `wrangler.jsonc`. The spec also says bounties are skipped (see C6).
**Fix:** update the spec row to the env var, or move the switch into the gyms table if gyms will toggle it themselves later.

### C11. Smaller items
- Dead imports in `apps/web/src/screens/Map.tsx`: `GymPayload` (line 1) and `shownGym` were unused at `35f5aba5`; recheck after K2's rewrite. *Neon also found.*
- `log.ts` returns early for game-off sends before GymRoom, bounties and the payoff data, but the web still runs the payoff and tick moment (K2 plan covers this). *Neon also found.*
- Docs (spec, K1 and K2 plans, peer-app research READMEs) are plain and well sourced. The two plan files keep the template "REQUIRED SUB-SKILL" header.

What's good: the Divisions tab drops cleanly to four columns, `/stack` redirects, You at 390 px and desktop has no gaps where rows were removed, and no console errors.
Screenshots: [climber-you-game-off-390.jpg](2026-12-09-build-audit/climber-you-game-off-390.jpg), [climber-you-game-off-desktop.jpg](2026-12-09-build-audit/climber-you-game-off-desktop.jpg)

---

## Shared with Neon, at a glance

| | Both | Neon only (confirmed) | Mine only |
|---|---|---|---|
| Setter | S1, S2 (revert), S5, S7, S9, S11, S12 (checkboxes), S14, dead code | S4, S6, S8 | S2 (off screen), S3, S10, S12 (map), S13, `ensureBuiltins` |
| Climber | C1, C2, C4, C5 (retry), C6, dead imports, payoff | none | C3, C5 (refetch), C7, C8, C9, C10 |
