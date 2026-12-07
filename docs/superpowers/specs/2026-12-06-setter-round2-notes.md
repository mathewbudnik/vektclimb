# Setter tool, round 2: owner's notes (2026-12-06)

The owner's second list, written down after round 1's reset and publish screens. These are problems to design for, not a design. Round 2 starts from here.

## 1. Duplicate climbs

Climbers ask about "the orange V5 on the Geo", and the answer is "front or back side?", and then "there are two orange V5s on the front". The setters try to catch this before it happens, but it still happens, and it reads badly in the app.

What it asks for:
- Flag the same colour and the same grade on the same wall or named structure (Geo, Comp Wall), and on facing sides of one structure.
- Catch it early: when the reset grid is planned and when setters pick their climbs, not after the climbs are up.

## 2. Style, planned before setting

Setters sometimes set three or four V7s that are all crimpy ("Cordo") problems. Kaya has style tags, but filling them in means a lot of screens and clicks per climb, so setters grab colours and grades, set, and fix the details afterwards.

What it asks for:
- A quick way to say what style a climb will be before it's set, as part of picking it. One tap, not a form.
- A check across the set: several climbs of the same grade with the same style gets flagged, like duplicates.
- Tagging after the fact has to be fast too: many climbs at once, not one screen per climb.

## 3. A fair pick

When setters don't talk to each other, the last person to pick gets what's left, for example a V0, V1, V2 and V3, instead of the usual spread (an easy, a medium and a hard, like a 2, 4, 6 and 8).

What it asks for:
- Show each setter's hand as they pick: who has which grades, and the spread each one is heading for.
- Warn before a pick leaves someone with a lopsided hand.

## 4. Seeing each other work

- A live view of who is picking what, and who is working on which climb or wall, so two setters don't collide. This is the "live crew board" and "claims" from the first list of complaints.

## Ties to what exists

- Round 1 has the count grid (reset and fill-in), the DNA style tags on each climb (terrain, holds, movement), setters on each climb, and Assignment.
- The first list of complaints (live crew board, claims, one-tap dot placement, invite-only) is in `2026-12-06-plastic-audit.md` on branch `claude/setter-backend-ae44b1`.
- Named structures (Geo, Comp Wall, Hummingbird) are in `packages/shared/src/wallNames.ts`. That is how "the same wall" can mean the whole Geo rather than Zone 21 alone.
