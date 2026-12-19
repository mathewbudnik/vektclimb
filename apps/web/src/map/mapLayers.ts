// The map-first map's layers (owner 2026-12-14): one at a time, none at the start of every visit. What each one prints is
// copied from the mock-up (lab/halftone-map/round2.ts and HalftoneMap.tsx), fed with real numbers instead of its invented ones.
import type { GymClimb, GymPayload } from '@vekt/shared';
import { floorOf } from './geometry';
import { climbsByWall, graded } from './model';
import { pinSpot } from './viewWalls';
import { REACH } from './wallHeat';

export type MapLayer = 'popularity' | 'territory' | 'friends' | 'mine' | 'projects';

/** The infrared ramp's swatch in the dock pill and the menu row (lab R3.tsx IR_BAR). */
export const IR_BAR = 'linear-gradient(90deg, rgb(58 36 150), rgb(128 44 160), rgb(214 70 110), rgb(236 132 62), rgb(250 232 178))';
/** The ink of the Mine layer's dots (lab round2.ts heatInk). */
export const MINE_INK = '#8D6BFF';

// Infrared: deep indigo far out, then magenta, orange, and a pale yellow at the hottest core. Quantised to a dozen inks (lab round2.ts).
const IR: [number, [number, number, number]][] = [
  [0, [58, 36, 150]],
  [0.3, [128, 44, 160]],
  [0.55, [214, 70, 110]],
  [0.75, [236, 132, 62]],
  [0.9, [244, 190, 96]],
  [1, [250, 232, 178]],
];
export function infrared(v: number): string {
  const t = Math.round(Math.min(1, Math.max(0, v)) * 12) / 12;
  let i = 1;
  while (i < IR.length - 1 && IR[i]![0] < t) i++;
  const [t0, c0] = IR[i - 1]!;
  const [t1, c1] = IR[i]!;
  const f = (t - t0) / (t1 - t0 || 1);
  const c = c0.map((x, k) => Math.round(x + (c1[k]! - x) * f));
  return `rgb(${c[0]} ${c[1]} ${c[2]})`;
}

/** A graded climb on the floor plan: its place at the foot of its wall (plan units). */
export type Spot = { id: string; wallId: string; x: number; y: number };
export function spotsOf(payload: GymPayload): Spot[] {
  const by = climbsByWall(payload.climbs);
  return payload.walls.flatMap((wall) =>
    (by.get(wall.id) ?? []).flatMap((climb, i) => {
      const at = pinSpot(wall, i);
      return at && graded(climb) ? [{ id: climb.id, wallId: wall.id, x: at[0], y: at[1] }] : [];
    }),
  );
}

/** The floor box with room for the busiest heat to fade out past the outer walls, so the box never cuts it. */
export function heatBox(payload: GymPayload): [number, number, number, number] {
  const f = floorOf(payload);
  return [f.x0 - REACH, f.y0 - REACH, f.x1 + REACH, f.y1 + REACH];
}

/** Traffic's contrast (owner 2026-12-16: "exaggerate the zones that are quite popular... some of the other zones we don't really
 * have to show as much"; 2026-12-18: "I don't want the whole gym glowing", only the hotspots): a stretch under a quarter of
 * the busiest stretch's sends shows nothing, and nor does one that is not in the busiest HOT_SHARE of the gym's climbs, so a
 * week when every wall is busy still shows only where it is busiest. Above that cut it rises from nothing, steeply, so the
 * few busiest stretches carry the map and nothing prints as stray specks on a quiet wall. `r` is the stretch's sends over the busiest's, `cut` the cut on that scale. */
export const QUIET = 0.25;
export const HOT_SHARE = 0.2;
// No floor in sends: live Silver Street had five sends in a week (2026-12-16) and a 2-send floor hid all of them.
export const trafficCurve = (r: number, cut = QUIET): number =>
  r >= 1 ? 1 : r <= cut ? 0 : ((r - cut) / (1 - cut)) ** 1.8;

/**
 * Each graded climb's heat, 0 to 1: its raw weight averaged with its two neighbours each side on the wall, then rescaled so the
 * hottest is 1 (lab round2.ts stretchHeat). `raw` is the climb's weight before smoothing. With `contrast` (Traffic, where raw is
 * sends) the rescale goes through `trafficCurve`, cut to the hotspots; climbs left at 0 are left out.
 * Empty when nothing is above 0.
 */
export function stretchHeat(payload: GymPayload, raw: (c: GymClimb) => number, contrast: boolean): Map<string, number> {
  const out = new Map<string, number>();
  const by = climbsByWall(payload.climbs);
  for (const w of payload.walls) {
    const list = (by.get(w.id) ?? []).filter(graded);
    const r = list.map(raw);
    list.forEach((c, i) => {
      let s = 0;
      let n = 0;
      for (let j = Math.max(0, i - 2); j <= Math.min(list.length - 1, i + 2); j++) {
        const k = 1 - Math.abs(j - i) * 0.3;
        s += r[j]! * k;
        n += k;
      }
      out.set(c.id, s / n);
    });
  }
  const top = Math.max(0, ...out.values());
  if (top <= 0) return new Map();
  // Traffic's cut: a quarter of the busiest, or where the busiest HOT_SHARE of climbs starts, whichever is higher.
  const sorted = [...out.values()].sort((a, b) => b - a);
  const cut = Math.max(QUIET, (sorted[Math.floor(sorted.length * HOT_SHARE)] ?? 0) / top);
  for (const [k, v] of out) {
    const h = contrast ? trafficCurve(v / top, cut) : Math.min(1, v / top);
    if (h > 0) out.set(k, h);
    else out.delete(k);
  }
  return out;
}

/** How many of the climbs sent in the last week there are in all: 0 means "No sends this week". */
export const popularSends = (climbs: Readonly<Record<string, number>> | undefined): number => Object.values(climbs ?? {}).reduce((a, b) => a + b, 0);

/** The mock-up's raw weight for Mine: a sent climb 0.8 (it has no tried climbs to give 0.35). */
export const MINE_WEIGHT = 0.8;
