// The one line a log earns (territory-bounties spec, step 1): what this log did to the wall or the area,
// predicted on the phone from the layer it already has, so it works offline. Whole points, no fractions.
import { withThe, type LayerStateDTO } from '@vekt/shared';
import { sendsToTake } from '../map/race';
import type { Prediction } from '../map/logReaction';
import type { Viewer } from '../map/print';

type Area = { name: string; holder: string | null; counts: Record<string, number>; walls: number };

export type TakeLineArgs = {
  prediction: Prediction;
  wallName: string;
  /** Points this log adds, in the wall's tier. */
  batch: number;
  /** Points one at-tier send is worth: gaps are said in sends, never in points. */
  perSend: number;
  layer: LayerStateDTO | undefined;
  viewer: Viewer;
  /** The wall's area, for crew members only. */
  area?: Area;
  /** Your crew's id when you are in one (area counts are keyed by side). */
  mySide: string | null;
  /** A side's display name, by crew id or player id; blank when unknown. */
  sideName: (id: string) => string;
};

export function takeLine({ prediction, wallName, batch, perSend, layer, viewer, area, mySide, sideName }: TakeLineArgs): string | null {
  const me = viewer.userId;
  if (me === null) return null;
  const nameOf = (id: string, shown: string) => sideName(id).trim() || shown.trim() || 'Someone';
  const holder = layer?.holder ?? null;
  const standings = layer?.standings ?? [];
  const mine = standings.find((s) => s.userId === me)?.live ?? 0;
  const rival = standings.filter((s) => s.userId !== me && !viewer.crewUserIds.has(s.userId)).reduce<(typeof standings)[number] | null>((best, s) => (!best || s.live > best.live ? s : best), null);
  const mateHolds = holder !== null && holder.userId !== me && viewer.crewUserIds.has(holder.userId);

  // Area lines are for crew members; the log adds one wall to the crew's count when it flips a wall the crew didn't hold.
  const crewSide = viewer.crewed && mySide && area ? mySide : null;
  const added = prediction.flip && !mateHolds ? 1 : 0;
  const crewCount = crewSide && area ? (area.counts[crewSide] ?? 0) + added : 0;
  const bestOther = area ? Math.max(0, ...Object.entries(area.counts).filter(([id]) => id !== crewSide).map(([, n]) => n)) : 0;
  const crewName = crewSide ? nameOf(crewSide, 'Your crew') : '';

  // The area outranks the wall: a take that flips the area is the bigger news, and the wall line would otherwise always win.
  if (crewSide && area && added && area.holder !== crewSide && crewCount > bestOther) return `${crewName} took ${withThe(area.name)}`;
  if (prediction.claim) return `${withThe(wallName, true)} is yours`;
  if (holder && holder.userId !== me && !mateHolds && prediction.flip) return `You took ${withThe(wallName)} from ${nameOf(holder.userId, holder.displayName)}`;
  if (holder && holder.userId !== me && !mateHolds) {
    // The gap is to the holder: whoever holds it is who you have to pass.
    const top = Math.max(0, ...standings.filter((x) => x.userId !== me).map((x) => x.live));
    const n = Math.max(1, sendsToTake(top, mine + batch, perSend));
    return `${n} more ${n === 1 ? 'send takes' : 'sends take'} ${withThe(wallName)}`;
  }
  if (holder?.userId === me && rival && rival.live > 0) {
    const n = Math.max(1, sendsToTake(mine + batch, rival.live, perSend));
    return `You hold ${withThe(wallName)}. ${nameOf(rival.userId, rival.displayName)} needs ${n} ${n === 1 ? 'send' : 'sends'} to take it`;
  }
  if (crewSide && area && crewCount > 0) return `${crewName} holds ${crewCount} of ${area.walls} in ${withThe(area.name)}`;
  return null;
}
