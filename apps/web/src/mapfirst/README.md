# Map-first shell

With the map-first switch on (`mapFirstOn()` in `map/mapFirst.ts`), the app is the map plus a few glass controls.
Every destination opens as a glass sheet over the map. There are no old pages and no tab bar. With the switch off,
every route is as it was.

## How it works

- `router.tsx` draws one `MapScreen` for `/` and for every sheet path below, outside the route outlet. The map stays
  mounted while sheets open and close, so the camera is where the climber left it. Other paths render their page
  with no tab bar. `/stack` (divisions, parked) goes to `/`; `/crew` goes to `/feed?view=crew`, the Feed sheet;
  `/?log=true` (the old tab bar's Log list) is the bare map.
- `SheetHost.tsx`, mounted once in `screens/Map.tsx`, shows the sheet the address names (`routes.ts` `sheetOf`). The
  address drives it, so Back, links and reloads work.
- Closing returns to `/`, with the camera unchanged, by any of: the sheet's own close button (it calls `onClose`), a
  drag on the grabber that ends well below the smallest height, Escape, or Back. Close goes back to the map's own
  history entry, so Back afterwards does not reopen the sheet. A link opened straight at a sheet gets a map entry put
  under it first.
- The dock's You pill opens the You sheet (`YouSheet.tsx`, at `/you`). Its rows swap it for their sheet (a replace,
  not a push), so closing that sheet lands on the map.
- A tap on a climb mark opens `/climb/$id` and does not move the camera. Over another sheet it takes that sheet's
  place. Holding a climb mark is still the quick log's flick.
- Holding a wall, its name or its count for 350 ms opens the zone card out of what was held (`useZoneHold.ts`). It
  has a history entry of its own, so Back closes it; so do Escape and a tap off it. "Show its climbs" closes it and
  glides the camera to that wall.
- `SheetHost` takes `onWall(wallId)`, the map's glide to a wall (`screens/Map.tsx` `tapWall`): the zone card's "Show its
  climbs" and the gym sheet's wall rows use it. The gym sheet gets it only for the gym on the map; then a row closes
  the sheet and glides there. `?wall=<id>` glides there too, once the load-in has ended (there is no wall sheet).
- The gym pill's menu lists the gyms and "About this gym", which opens `/gym/$slug`.

## Registry contract

Exact paths and exports. The shell ships a stub at each path; the branch that builds the sheet replaces the file and
keeps the export and its props. Optional extra props are fine.

| Path | Opens at | Export |
| --- | --- | --- |
| `climbsheet/ClimbSheet.tsx` | `/climb/$id` | `ClimbSheet(props: { climbId: string; onClose: () => void })`; the host also passes `onOpenClimb(climbId)`, which opens another climb in its place |
| `climbsheet/ZoneCard.tsx` | hold on a wall | `ZoneCard(props: { wallId: string; anchor: DOMRect; onClose: () => void; onZone?: (wallId: string) => void })`: "Show its climbs" calls `onClose`, then `onZone` (the host's glide). `onOpenClimb` is no longer used |
| `mapfirst/sheets/ProfileSheet.tsx` | `/profile`, `/climber/$id` | `ProfileSheet(props: { userId?: string; onClose: () => void })`; no `userId` means the signed-in climber |
| `mapfirst/sheets/SessionSheet.tsx` | `/session/$id` | `SessionSheet(props: { sessionId: string; onClose: () => void })` |
| `mapfirst/sheets/FeedSheet.tsx` | `/feed` | `FeedSheet(props: { onClose: () => void })` |
| `mapfirst/sheets/ProjectsSheet.tsx` | `/projects`, `/lists`, `/lists/$id` | `ProjectsSheet(props: { onClose: () => void; list?: string })`: `list` (from `/lists/$id`) opens it on that list |
| `mapfirst/sheets/InboxSheet.tsx` | `/inbox` | `InboxSheet(props: { onClose: () => void })` |
| `mapfirst/sheets/SettingsSheet.tsx` | `/settings`, `/settings/delete` | `SettingsSheet(props: { onClose: () => void })`; it opens on its Delete account page itself at `/settings/delete` |
| `mapfirst/sheets/GymSheet.tsx` | `/gym/$slug` | `GymSheet(props: { slug: string; onClose: () => void; onWall?: (wallId: string) => void })`: the host passes `onWall` (close, then glide) for the gym on the map only |

Rules for a sheet:

- Render one `GlassSheet` from `design/sheetKit.tsx` (it carries `data-sheet`). The host renders it inside
  `AnimatePresence`, so the kit's exit slide plays.
- Call `onClose` from the close button. Do not navigate to `/` yourself.
- Sub-pages inside a destination (a thread, a list, delete account) are pushed inside the sheet by its owner, not
  through the router.
- A menu inside a sheet should use `GlassMenu` (its `data-menu-scrim` makes Escape close the menu, not the sheet).
- To open another sheet from inside one, navigate to its path. To open a climb, prefer `onOpenClimb` where it is given.
