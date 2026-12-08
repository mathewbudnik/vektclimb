# Strava pass, step 4c: Crew

Spec: `docs/superpowers/specs/2026-12-06-strava-pass-design.md` (Layout: "Avatars are round. With no photo, they show initials on `--tile`. Your own row has the accent tint, an accent avatar and an accent name." Colour: the accent goes only on yours, active, selected, progress and the primary button). Crew lives in Settings' Crew section (`settings/CrewSettings.tsx`) and the Feed's Crew tab join form (`feed/CrewJoin.tsx`, already in the pass).

## Global constraints

- Classes and markup only; no behaviour change. Keep every `data-*`, `aria-*`, role, accessible name and visible text a test reads (`e2e/crew.spec.ts` reads `[data-roster] li` text such as "2 walls", "No walls yet").
- Chivo 400/500/600; sizes 22 / 15 / 13. No uppercase, no tracking on labels (the invite code keeps its letter spacing: it is a code to read out, not a label).
- Run `npm run typecheck -w apps/web` and `npx vitest run` in `apps/web`. Commit with a message ending `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Task 1: the roster and the crew header (`apps/web/src/settings/CrewSettings.tsx` only)

1. Roster rows: replace the per-member `DivisionCrest` (size 28) with the feed's round avatar, `Avatar` from `../feed/cards/parts` at `size={36}`, `you={m.you}`. Remove the `DivisionCrest` import and the `crestFloor` variable if now unused. The row is `min-h-14`, unchanged.
2. Your own row: the name span gets `text-yours` (accent name); other rows keep `text-fg`. The row itself gets the accent tint `bg-[var(--yours-tint)]` with `-mx-4 px-4` so the tint runs edge to edge inside the section's 16 px margins (check the Section padding in `screens/Settings.tsx`: `px-4 ... lg:px-8`; use `-mx-4 px-4 lg:-mx-8 lg:px-8`).
3. Wall counts: accent only on your own row. Yours: `text-yours` when walls > 0; every other member: `text-fg` when walls > 0; `text-fg-muted` for none (as now).
4. Crew name: `text-[17px] leading-snug font-semibold` becomes `text-[15px] leading-snug font-semibold`.
5. The link to the Feed's Crew tab (`text-fg underline underline-offset-4`) becomes plain accent text with no underline: `text-ink-yours-text` if that utility exists in `styles/tokens.css` `@theme`, otherwise `text-yours`.
6. Before finishing, grep `apps/web/e2e/icon-audit.spec.ts` and any spec for crests expected in the Crew section/roster; if a test requires roster crests, report it as a concern instead of editing the test.
