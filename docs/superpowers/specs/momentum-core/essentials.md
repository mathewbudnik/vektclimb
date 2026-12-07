# A gym's own climbing app: the essentials (2026-12-06)

This is the case for a neutral logging app that a gym chain like Momentum runs as its own. It would replace KAYA for members and Plastick for setters, with VEKT's territory game as an optional layer. Mocks: `board-core.png` (from `core.html`). It builds on `docs/competitive-audit-2026-11-26.md` and `docs/parity-2026-11-27.md`.

## Why the obvious isn't done already

Every current product owns one half of the loop:

| | What it's for | Where it falls short for a gym |
|---|---|---|
| KAYA | Climber logbook and outdoor guidebooks, with a social feed | Crash and freeze reports. Gym logging competes with social and outdoor features. Grade votes are anchored to the setter's grade. The gym's members, brand and data sit inside KAYA's app. |
| Plastick (KAYA for gyms) | Setter planning and publishing | Setters (the owner among them) find it clunky, buggy on mobile and rarely updated. Member feedback barely reaches the setting team. |
| Strava | Workouts, feed, segments | No routes. A session is just a timed "rock climbing" activity. |
| TopLogger | Gym route lists, new-route and reset alerts, gym map, rankings, comps | Thin social, a generic look, and the gym is a tenant, not the owner. |
| Griptonite, Klimbz, Pebble, ClimbTime | Setter management, inventory, grade-spread alerts | Back-office only. Members never see the result. |

The hard part isn't any one feature. It's closing the loop, and that is why nobody has done it: it means building both the setter tool and the member app, keeping the data live, and getting a gym to switch its setting workflow. A setter employed by the gym is the rare person who can get that switch made.

## The loop

**Setters publish, members climb, log and rate, setters see.**

1. **Setters publish.** A set goes live in the app the moment it's hung, and stripped climbs archive themselves. The route list is never stale. That's the reason members open a gym app at all, and it's free when the setter tool and the member app are one system.
2. **Members climb.** They find a climb by wall, colour and grade. The climbs are listed left to right on the wall, with a strip showing where on the wall each one is.
3. **Members log.** Two taps (Log, then Flash, Sent or Tries) and one save per wall. It works offline, because gym basements lose signal, and sessions group themselves.
4. **Members rate, after logging and optionally.** A blind grade feel (soft, right, hard) before they see anyone else's. Then a quality vote, and a one-tap "something's wrong" (spinner, broken, dirty). Never a form before the log.
5. **Setters see.** Per wall: consensus against the posted grade, sends and flash rate per climb, open hold reports, and grade spread against the gym's target. This is the part the gym pays for.

## Member essentials (the floor)

- A live list of current climbs, with **new this week** and **coming down soon**. "Last chance" is urgency KAYA doesn't use.
- The reset calendar ("Zone 4 resets Tuesday"). Gyms know it, apps don't show it.
- Fast offline logging, sessions, and a logbook that survives resets. A stripped climb stays readable as "V5 Orange · Zone 3 · Nov".
- One logbook across every location of the chain.
- Beta video per climb.
- Progress: grade pyramid, a monthly goal, session history.
- Quiet social: follow people, and the feed is off unless you want it.
- Your data: export, delete, privacy.

## What the gym gets (why it pays)

- Its own app, under its name.
- A setter tool its setters chose, with their feedback built in.
- Member feedback in numbers.
- Alerts and the reset calendar that bring members back.
- Optional league or territory nights.

The territory game stays one switch in the Logbook. A gym turns it on per location, a climber opts in, and it keeps its own colours (electric indigo against red) wherever it appears.

## Open questions for the owner

- Pitch the setter tool first, or the member app first? A gym buys the first; members feel the second.
- What Momentum pays for today (KAYA for gyms runs about $83 a month per location, as the audit found) and who decides the switch.
- The conflict of interest: selling to your employer, IP and invention-assignment terms. That's a conversation for a lawyer before the pitch.
