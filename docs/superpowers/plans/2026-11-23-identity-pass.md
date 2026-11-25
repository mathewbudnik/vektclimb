# Identity pass: the rest of the app speaks like MAP

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** STACK, CREW, PROFILE, the TV, onboarding and the shared shell lose the drafting tells your notes named, and read like the finished MAP: quiet print, Hanken Grotesk, sentence case, with colour living in the solids.

**Why:** the overnight browser self-check (2026-11-23) found that MAP is clean but every other screen still carries what you flagged on 2026-11-22:
- `//` separators
- spaced uppercase mono labels
- crosshair corner marks
- Archivo display type
- boxed chips and a boxed tab bar
- big-number-plus-tiny-label stat rows
- progress bars

**Spec:** this document. It applies the same rules as `2026-11-22-map-flow-design.md` (Global Constraints) to the other screens. The tells come from the memory "Avoid AI design tells in VEKT".

**Tech:** React 19, Tailwind, `apps/web/src/styles/tokens.css`, motion/react, GSAP (STACK).

## Global Constraints

- One family: Hanken Grotesk. `--font-sans`, `--font-display` and `--font-mono` all resolve to Hanken; mono is not used anywhere. Numbers use `font-variant-numeric: tabular-nums`.
- Sentence case for every label, heading and action. The only exceptions are tier names (Base, Core, Prime, Apex, which are proper nouns) and the invite code.
- **Banned:**
  - `//` in user-visible text
  - spaced uppercase mono labels
  - crosshair or crop marks
  - boxed chips or tags
  - boxed buttons or tabs (an action is a plain underlined text button at least 44 px tall)
  - progress bars or meters
  - big-number-plus-tiny-label stat rows
  - ▶ and ⚡ glyphs
  - `·`-joined meta strings
- **Inks:** cobalt `#2B59C3` = you and your crew; vermilion `#E84A27` = anyone else; ink = open. For text, use the text-only vermilion `--ink-vermilion-text` (#C73513). Colour lives in solids (planes, ribbons, walls), not in small UI.
- A number lives in a sentence ("Your crew holds 7 walls in Core."), or in a plain row with its unit ("27 sends, 30%").
- Keep every existing motion the owner liked: the STACK exploded-planes animation, the PROFILE ribbon, the CREW replay.
- Keep behaviour and test ids. Update e2e text assertions to the new copy. Don't weaken behavioural assertions.
- Each task re-shoots its screen's checkpoint screenshots (`SHOTS=1`) at 390x844 and 1920x1080 and opens them.

## Review Focus

1. A screen can still render an old tell from a rarely seen state (error, zero, signed-out, TV). Grep each screen file for `//`, `vekt-mono`, `uppercase`, `tracking-[`, `border` on inline buttons, `Chip`.
2. Removing the giant title must not leave the screen without a heading for screen readers. Each screen keeps an `h1`.
3. The dark STACK screen must keep its contrast after the type change.
4. TV is read across a room, so it keeps large sizes.
5. Copy that used `//` as a separator must become a real sentence, not just the same words with the slashes deleted.

---

### Task 1: Shell: type, frame, tab bar

**Files:** `apps/web/src/styles/tokens.css`, `apps/web/src/design/Frame.tsx`, `apps/web/src/design/TabBar.tsx`, `apps/web/src/design/Chip.tsx` (delete it if no longer used after Tasks 2–4; otherwise leave it for them), `apps/web/src/design/LogButton.tsx`, `apps/web/index.html` (fonts), and the e2e tests that read the shell.

- **Type:**
  - `--font-sans`, `--font-display` and `--font-mono` all become `"Hanken Grotesk", system-ui, sans-serif`.
  - `.vekt-display` becomes Hanken 600 with `font-stretch` normal and tight tracking (`-0.02em`).
  - `.vekt-mono` becomes Hanken 400 with `tabular-nums` and no uppercase or tracking.
  - The `.map-print` overrides become redundant: remove them.
  - Drop the Archivo and Plex font loads, and confirm with a network check in e2e that they no longer load.
- **Frame:**
  - Remove the four crosshairs and the `VEKT // SST` slug.
  - The title is sentence case ("Map", "Stack", "Crew", "Profile"), Hanken 600, 40 px on mobile and 72 px from lg up, `leading-none`, in an `h1`.
  - The gym's short name ("SST") sits small and muted on the right, as plain text with no `//`.
  - Keep the hairline border.
- **TabBar:**
  - Remove the black filled active cell and all cell borders.
  - Labels are plain title case ("Map", "Stack", "Crew", "Profile") in Hanken 600, 15 px.
  - The active tab gets text-fg plus a 2 px ink underline, using the same motion `layoutId` slide as the tier selector. Inactive tabs are text-fg-muted.
  - Hit targets are at least 44 px. Keep `nav` semantics and `aria-current="page"`.
  - Desktop keeps the side rail with the same treatment.
- **LogButton:** if it is a boxed button, make it a plain underlined text action.
- **Tests:**
  - A new e2e test, `'shell has no drafting chrome'`: on every route, assert there are no crosshair svgs, no `//` in the page text, no element with a `font-family` containing Archivo or Plex, and no tab with a filled background.
  - Re-shoot `02-map-default`, `09-stack-signed-in` and `11-crew-joined` at both sizes.
- **Commit:** `refactor(shell): Hanken everywhere, plain frame and tabs`

### Task 2: STACK

**Files:** `apps/web/src/screens/Stack.tsx`, `apps/web/src/stack/*`, `apps/web/e2e/stack*.spec.ts`

- Keep the exploded planes and their animation.
- The owner wants more cobalt and vermilion on STACK. Each plane's held walls print as cobalt or vermilion halftone solids, using the same `inkFor` rule as MAP. Open walls stay as the white outline.
- Remove:
  - "TIERS // EXPLODED VIEW"
  - the `//` in labels
  - the mono "V8+" style labels
  - "YOU" in vermilion (wrong ink, and an uppercase tag)
  - the tier progress bar
  - "CONTROL // CORE V3-4 / 64 % HELD / SECTOR 03"
  - "CORE // HELD 06 · CONTESTED 01 · FADING 01"
- Plane labels are the tier name in Hanken 600 with its band below in Hanken 400. Your tier gets a cobalt underline, not a tag.
- Below the planes, one sentence for the focused tier, e.g. "In Core you hold 64% of the gym: 6 walls, one contested and one fading." Signed out: "In Core, 64% of the gym is held." Number words are fine for 1–12 inside sentences.
- Tapping a plane focuses it, as today.
- **Tests:** update `stack.spec` copy, and add an assertion that no progress bar and no `//` remain. Re-shoot the 09 STACK shots.
- **Commit:** `refactor(stack): planes in ink, one sentence instead of a dashboard`

### Task 3: PROFILE

**Files:** `apps/web/src/screens/Profile.tsx`, `apps/web/src/profile/*`, `apps/web/e2e/profile*.spec.ts`

- Remove the boxed title chips (SLAB II / CRIMP I / OVERHANG II), the `//` labels, the mono "3,120 XP / 480 TO LV 08" stat row and the big "07".
- The header reads as a name plus a sentence:
  - "Mat", Hanken 600, 28 px
  - "Level 7 in Core. 480 XP to level 8." in Hanken 400
  - Titles as a plain comma list: "Slab II, Crimp I, Overhang II."
- Keep the style ribbon. Its caption becomes one plain sentence ("Band width is your share of sends."). When there is no data, use the existing empty-state copy rewritten in sentence case without `//`.
- Style rows: name in sentence case, Hanken 600, 17 px, with "27 sends, 30%" on the right. Not Archivo, not uppercase.
- Rewrite every other section (FA rights, banners, history, zero, error, name-it) in sentence case without `//`. The empty state names the next title as a sentence: "No titles yet. Slab I comes at 10 sends."
- **Tests:** update `profile.spec` copy and re-shoot the 10 PROFILE shots.
- **Commit:** `refactor(profile): name and level as a sentence, no chips`

### Task 4: CREW, TV, onboarding, replay

**Files:** `apps/web/src/screens/Crew.tsx`, `apps/web/src/crew/*`, `apps/web/src/tv/Tv.tsx`, `apps/web/src/screens/Onboarding.tsx`, `apps/web/src/screens/Stage.tsx`, `apps/web/src/replay/SinceLastVisit.tsx`, `apps/web/src/profile/NameIt.tsx`, `apps/web/src/log/useLogQueue.tsx`, and their e2e specs.

- **CREW:**
  - The roster drops its bars. Each row is a name plus a count with its unit ("3 walls").
  - Your crew's numbers are cobalt, because your crew's ink is cobalt. Today the bars are vermilion, which is wrong.
  - "7 layers held by your crew" becomes a sentence: "Low Tide holds 7 walls across the tiers."
  - Open seats are one line: "4 open seats."
  - Any ghost table on the roster sheet becomes plain rows.
- **TV:**
  - Remove "03 // CREWS", "VEKT // SST // …" and the `// n CLIMBS` labels.
  - Use large Hanken headings in sentence case. TV sizes stay large; it's read across a room.
- **Onboarding, Stage, SinceLastVisit, NameIt, useLogQueue toasts:** sentence case, no `//`, no mono, no boxed buttons.
- **Tests:** a shared e2e test, `'no drafting tells on any screen'`. It visits MAP, STACK, CREW, PROFILE, TV, onboarding and the profile and crew zero and error states, then asserts: no `//`, no Archivo or Plex, no `[role=progressbar]` and no progress-bar markup. Re-shoot the 11 CREW and TV shots.
- **Commit:** `refactor(crew,tv): rows not bars, sentences not slashes`
