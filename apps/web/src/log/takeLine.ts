// The one line a log earns (territory-bounties spec, step 1): what this log did to the wall or the area,
// predicted on the phone from the layer it already has, so it works offline. Whole points, no fractions.
import type { LayerStateDTO } from '@vekt/shared';
import type { Prediction } from '../map/logReaction';
import type { Viewer } from '../map/print';

type Area = { name: string; holder: string | null; counts: Record<string, number>; walls: number };

export type TakeLineArgs = {
  prediction: Prediction;
  wallName: string;
  /** Points this log adds, in the wall's tier. */
  batch: number;
  layer: LayerStateDTO | undefined;
  viewer: Viewer;
  /** The wall's area, for crew members only. */
  area?: Area;
  /** Your crew's id when you are in one (area counts are keyed by side). */
  mySide: string | null;
  /** A side's display name, by crew id or player id; blank when unknown. */
  sideName: (id: string) => string;
};

/** "the Cave", but "Zone 5": a wall named with a number takes no article. */
const the = (name: string, capital = false) => (/\d$/.test(name) ? name : `${capital ? 'The' : 'the'} ${name}`);

export function takeLine({ prediction, wallName, batch, layer, viewer, area, mySide, sideName }: TakeLineArgs): string | null {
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
  if (crewSide && area && added && area.holder !== crewSide && crewCount > bestOther) return `${crewName} took ${area.name}`;
  if (prediction.claim) return `${the(wallName, true)} is yours`;
  if (holder && holder.userId !== me && !mateHolds && prediction.flip) return `You took ${the(wallName)} from ${nameOf(holder.userId, holder.displayName)}`;
  if (holder && holder.userId !== me && !mateHolds) {
    const short = rival ? Math.max(1, Math.round(rival.live - mine - batch)) : 1;
    return `${short} from taking ${the(wallName)}`;
  }
  if (holder?.userId === me && rival && rival.live > 0) {
    return `You hold ${the(wallName)}, ${Math.round(mine + batch - rival.live)} ahead of ${nameOf(rival.userId, rival.displayName)}`;
  }
  if (crewSide && area && crewCount > 0) return `${crewName} holds ${crewCount} of ${area.walls} in ${area.name}`;
  return null;
}
