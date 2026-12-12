# Motion audit and plan (2026-12-12)

Owner, 2026-12-12: the four send motions are the right direction. Apply the same quality everywhere
(button presses, sends, screen changes) so the app feels like a modern app (Whoop, Strava). Keep our own
Remix line icons and animate them ourselves; don't switch to Lucide (too common). Restyling is fine if the
result is unique and holds the identity.

This is a count from the code (`apps/web/src`, 277 screens and components), not a click-through of every
screen. Each build step below ends with a click-through and screenshots.

## What's already right

- One spring and one press time exist as tokens (`--spring`, 290 ms; `--press-ms`, 60 ms).
- `.vekt-press` and `.vekt-cta` give a squash on press and a spring back.
- The four send motions (check draws, chip turns to sent, Sent ticks in, count rolls).
- Reduced motion is respected in 21 places. Haptics exist (`design/haptics.ts`) with three strengths.

## What's off

| # | Finding | Count |
|---|---|---|
| 1 | **Buttons with no press feedback.** Tapping them shows nothing. | Corrected while building step 1: the first count (78 files) missed buttons that get their press from a shared style. On the climber side only 3 were truly dead (the map's crown line, the Climber DNA bars, the inline Check in link). The setter side is not re-counted yet. |
| 2 | **Sheets and dialogs that pop in with no motion.** | 12 of 19, including Log send, Filters, the gym picker, the map key, the goal sheet and the tags step |
| 3 | **No shared timing.** Durations and curves were picked one at a time. | 25 different durations (60 ms to 7 s) and 7 different curves in the CSS; Tailwind adds 75, 100, 120, 150, 200 and 300 ms |
| 4 | **Loading is a word, not a shape.** No skeletons anywhere. | "Loading…" appears 65+ times; 0 skeleton components |
| 5 | **Screen changes are mostly hard cuts.** Only the map, the stack screen, the gym sheet and Climber DNA animate between views. | 4 files |
| 6 | **Haptics are rare, and silent on iPhone.** They used the browser's vibrate call, which iPhones don't have, so in the iOS app only one moment had a haptic. | 13 files call them |
| 7 | **Three motion systems side by side.** CSS keyframes, the `motion` library (22 files) and GSAP (installed). | — |
| 8 | **Leftover keyframes from the old style.** `k-*` (21) and `div-*` (6) keyframes; several are unused (`k-chk`, `k-crown`, `k-zap`, `k-emblem-pop`). | 27 |
| 9 | **Empty states are a bare line of text.** | 25 |

## The rules to apply (one small system)

- **Three durations:** press 60 ms, standard 200 ms (colour, fade, small moves), enter 300 ms (sheets, screens,
  the send motions). Nothing longer except ambient loops.
- **Two curves:** the existing spring for anything that lands (press release, sheet, chip), and one ease-out
  for fades and exits. Exits are faster than entrances.
- **Every tappable thing answers the finger:** squash to 0.96–0.97 on press, spring back, light haptic on
  toggles, firmer haptic on a send.
- **Things come from somewhere:** sheets rise from the bottom edge, a pushed screen slides in from the right,
  a number that changes rolls, a state that changes on an icon draws or ticks.
- **Our icons only.** Remix line icons, animated with the same three techniques as the send (draw, tick, roll).
  No new shapes, glow, rings or confetti.
- **Loading has the shape of what's coming:** grey rows and cards that match the layout, no shimmer sweep.
- **Reduced motion:** everything above becomes an instant change or a plain fade.

## Build order (one small PR each)

1. **Motion tokens and the press rule.** Add the three durations and two curves as tokens; one shared button
   press; fix the 19 climber files with dead buttons. Smallest change, felt on every screen.
2. **Sheets.** One shared enter/exit for all 19 sheets and dialogs (rise, dim, drag-settle).
3. **Screen changes.** Push/pop slide between list → climb → back; tab changes cross-fade.
4. **State changes on our icons.** Extend the send techniques to: like/react, follow, add to list, check-in,
   project toggle, filter on/off, timer start/stop.
5. **Loading skeletons** for the Log list, climb page, feed, You.
6. **Clean-up.** Remove unused `k-*`/`div-*` keyframes, move the Tailwind one-off durations onto the tokens.
7. **Setter side** (59 files): the press rule and sheets only. It stays a plain tool.

Steps 1–3 change how the whole app feels and touch no layout. Steps 4–5 are per screen.

## Step 1, built 2026-12-12

- Tokens: `--press-ms` 60, `--fade-ms` 200, `--move-ms` 300, `--spring`, `--ease-out`. The send motions and chips now use them.
- Chips spring back on release like the other buttons. `.vekt-dim` is the quiet press for text links and rows.
- The three dead climber buttons now answer a press.
- Haptics: one app-wide listener gives a tick on every toggle and tab and a firmer one on every main action; a
  send gives a success haptic. They now go through the iOS app's haptics engine (not checked on a real phone yet).
