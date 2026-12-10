# Design pass, overnight log (2026-12-10)

Branch `claude/design-pass-636b32`, local only, not pushed. Rules from the parent session: build the foundation without waiting for a yes, owner vetoes in the morning. Plan a day / auto pool and the climber filters / climb page are left until last.

## Calls made
- Went ahead on the foundation mockups without the owner's yes (parent session's instruction, owner asleep). Mockups in `docs/design/foundation-mockups/`, screenshots copied to `docs/audits/design-pass/`.

## Check in the morning
- **Geo with routes: Geo 20 is flagged `kind='rope'` in the seeded setter data** (Zone 20). Staging and my local copy list it under "Walls (Routes)". Not fixed, not a design file. Reset it in the staging DB or re-seed. Details in the audit.
- Light mode now uses a grey page (#F3F3F6) with white raised cards; the Strava-pass white page is gone. Veto point.
- Feed tab icon is still the house icon (remixIcons.tsx is also edited on the kaya branch).
- Sheet/drawer exits and back-direction page slide: sheet exit done for the setter Sheet only; climber sheets not yet.
- TabBar.tsx will conflict with claude/kaya-climber-map-532c02; resolve by keeping its tabs filtering and my PILL/TAB classes.
- 22 files on the kaya / setter-auto-pool branches were left out of the font-size codemod.
- Setter climb cards: status pill is now green when Complete, grey otherwise (indigo reserved for primary action).
