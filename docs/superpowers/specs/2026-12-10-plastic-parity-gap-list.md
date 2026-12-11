# Plastic setter parity: what VEKT still lacks (2026-12-10)

Checked read-only in Plastic's source notes (Claude in Chrome was not connected overnight, so nothing was re-opened live). Source: the rebuild map (`docs/superpowers/specs/2026-12-09-plastic-rebuild-map.md`, built from Plastic's source and read-only looks at SST) and the baseline notes in the shared notes folder. Claude in Chrome was not connected overnight, so nothing here was re-opened in Plastic tonight. Each row says what the earlier check found.

## Already closed (merged or on a local branch)

On local branches as of 2026-12-10: gym info menu (`claude/setter-gym-menu`, 0058); contacts and automated reports with sending off (`claude/setter-contacts`, 0059); wall line editor for walls added in VEKT (`claude/setter-wall-editor`); auto pool (`claude/setter-auto-pool`).


Zone page tabs (#69), moving a climb to another wall (#70), the Setters page (#71), map marks at each climb's spot (#72), grade and status filters (#73), sections (#74), live set (#76), map filter and strip by colour or tag (#77), reset parity (#78), hide grades per kind (#79), gym tags and tag mode (#80), Solo/Collab and the status prompts (#81), Comments & ratings (#82). On local branches: gym info menu (`claude/setter-gym-menu`), auto pool (`claude/setter-auto-pool`).

## Still missing, in the order they get built

| # | Plastic has | VEKT today | Notes |
|---|---|---|---|
| 1 | **Done: drag and drop** (the owner named it; Plastic itself doesn't drag climbs): move a climb into a slot, reorder a stretch, and move a dot, by dragging | Move by changing the climb's wall (#70) or the board's position buttons. No dragging | **Plastic doesn't do this for climbs.** Its location dot moves by re-tapping, and only the staff map editor drags walls (`B-map-walls-dots.md`). This is a VEKT improvement, not parity. Build it for the crew's ask. D1: drag on the board, pool climb into a slot, slot to slot in one stretch, slot to another stretch. D2: drag a climb's dot along its wall on the zone map instead of re-tapping. Plan `docs/superpowers/plans/2026-12-10-drag-and-drop.md` |
| 2 | Map editor and wall drawing (Plastic staff only) | **Part**: new wall, and move, turn and redraw its line, for walls added in VEKT | Seeded walls stay read-only; sector photos and 8-handle scaling are not built |
| 3 | Contacts, automated reports | **Done** (sending off) | Branch `claude/setter-contacts` |
| 4 | Map filter criteria: colours, rating, ascents, comments, beta videos, grade accuracy, setter media, points, anchors, lead | Grade, date, age, walls, setters, tags, benchmark, gem | Colours done (map filter, `claude/setter-map-filter`). The rest needs data VEKT doesn't hold or doesn't read yet: points, anchors, lead, setter media and beta videos need new fields on the floor read; rating, ascents, comments and grade accuracy are climber data |
| 5 | Map ⋮: strip by anchors, print climb cards from the map, comments and ratings CSV, map PDF, embed | Strip by colour and tag only | Strip by anchors, print from the map and the CSV. Map PDF and embed stay out |
| 6 | Basic report: start vs end comparison, PDF | Setters and Spread, no comparison | Add start-vs-end. PDF later |
| 7 | Profile page | A profile menu only | Small page: the setter's own stats from the Setters page |
| 8 | Custom circuits | Missing | **Ask the owner first**: only colour circuits showed at SST |
| 9 | News posts | Missing | Climber-facing, out of scope for setting |

Not wanted: RIC (Momentum doesn't use it), gym grading-system switch (VEKT is fixed to V and YDS), competition categories, gender charts, public embed.
