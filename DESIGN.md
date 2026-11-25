# DESIGN.md

How VEKT looks and feels. These are preferences, not laws. Each one carries the date it was set. When the owner changes their mind, rewrite the line and the date; don't pile new rules on top.

Last rewritten: 2026-11-24 (reset, see `docs/reset-2026-11-24.md`).

## The formula

VEKT is a gamified Strava for bouldering gyms. **Strava's screen structure, Duolingo's celebrations, VEKT's game.**

For every screen:
1. Name the proven screen it copies.
2. Match its anatomy closely: header position, what's bold, alignment, spacing, where the main action sits.
3. Apply VEKT's tokens.
4. Use placeholders for every icon and image.

| VEKT screen | Copy from | What to copy |
|---|---|---|
| Map (home) | Strava Record (2025) / Maps tab | Map always behind; stats and detail ride on a sheet over it |
| Log a climb | Strava kudos, Duolingo "one lesson counts" | One tap to log; optional details after, never a form first |
| Tick moment | Duolingo lesson complete | Full-screen moment: what you earned, streak, then Continue |
| Wall sheet | Strava segment page + club leaderboard | Header, your effort, top of the board, then you with the people just above and below; "N more to take it" |
| Divisions | Duolingo leagues | Weekly league list, promotion and demotion zones, countdown |
| Crew | Strava club page | Name with settings top-right, one Join action, recent activity, weekly stats |
| Profile | Strava You tab | Progress summary first, then activity list; trophies behind the avatar |
| Feed | Strava home feed | Who, where, one hero visual, three numbers, kudos |

If a proven pattern clashes with something below, the proven pattern wins and the owner hears about it.

## Tokens (2026-11-24)

- Type: Chivo.
- Yours: indigo `#6F00FF`. Rivals: red `#F15060`. Background: paper `#F4F3EE`. Text: near-black.
- The code in `apps/web/src/styles/tokens.css` still uses the older cobalt and vermilion. It moves to indigo and red as each screen is finished.

## Map (2026-11-24)

- Iso walls built from Plastic outlines, one height, with Plastic's floor zones underneath.
- Pan, zoom and turn. Tapping a wall or its zone highlights it and fades the rest.
- Indigo walls are yours, red walls are rivals'. The map is the one place with print texture (halftone faces).

## Keep out (2026-11-24)

- Narrated two-beat headlines ("4 walls in your ink. Ana's got 6.").
- `//` separators and spaced uppercase mono labels.
- Decoration that carries no information.

Anything Strava or Duolingo actually does is allowed: chips, cards, centred titles, underlined tabs.

## Art (2026-11-24)

- No new icons, marks or illustrations until the flows are finished.
- Placeholders: Phosphor duotone icons, one set everywhere.
- When the flows are done, the list of placeholders in the working app becomes the art spec.
- Earlier art work is parked, not deleted: `docs/brand/`, the Figma Marks page, `docs/ART_REQUESTS.md`.
