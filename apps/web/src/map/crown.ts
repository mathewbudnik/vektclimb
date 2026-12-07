// The crown line on the map: who holds the most walls in the gym and the fewest sends for you to pass them.
import type { LayerStateDTO } from '@vekt/shared';
import { sendsToTake } from './race';

export type CrownLine = {
  /** Empty = the crown is open; 2 or more = a tie. Your own entry is named "You", never your display name. */
  holders: { userId: string; name: string }[];
  count: number;
  /** Walls you hold; null signed out. */
  mine: number | null;
  /** Null when you wear it alone, signed out, or there is no route. */
  sendsToCrown: number | null;
  /** When you wear it alone: how many walls the runner-up trails by. */
  behind: number | null;
  /** The runner-up's name when you wear it alone. */
  runnerUp: string | null;
  /** You are one of the holders. */
  youHold: boolean;
};

const nameOf = (name: string) => name.trim() || 'Someone';

/** Sends to take one wall, never below one. Open walls cost one. */
function wallCost(layer: LayerStateDTO, me: string, perSend: number): number {
  const holder = layer.holder;
  if (!holder) return 1;
  const heldLive = layer.standings.find((s) => s.userId === holder.userId)?.live ?? layer.standings[0]?.live ?? 0;
  const mineLive = layer.standings.find((s) => s.userId === me)?.live ?? 0;
  return Math.max(1, sendsToTake(heldLive, mineLive, perSend));
}

const prefix = (costs: number[]) => {
  const sorted = [...costs].sort((a, b) => a - b);
  const sums = [0];
  for (const c of sorted) sums.push(sums[sums.length - 1]! + c);
  return sums;
};

/** Fewest sends so you end strictly above everyone: k walls taken from the first other holder, j from the rest. */
function sendsToCrown(walls: LayerStateDTO[], holders: string[], count: number, me: string, mine: number, perSend: number): number | null {
  const first = holders.find((id) => id !== me);
  if (first === undefined) return null;
  const alone = holders.length === 1;
  const a: number[] = [];
  const b: number[] = [];
  for (const w of walls) {
    if (w.holder?.userId === me) continue;
    const cost = wallCost(w, me, perSend);
    if (w.holder && !w.holder.character && w.holder.userId === first) a.push(cost);
    else b.push(cost);
  }
  const prefA = prefix(a);
  const prefB = prefix(b);
  let best: number | null = null;
  for (let k = 0; k <= a.length; k++) {
    // A lone holder drops as you rise (2 per take); another tied holder stays at `count`, so only 1 per take.
    const need = count - (alone ? 2 * k : k) - mine + 1;
    const j = Math.max(0, need);
    if (j > b.length) continue;
    const cost = prefA[k]! + prefB[j]!;
    if (best === null || cost < best) best = cost;
  }
  return best;
}

export function crownLine(layers: LayerStateDTO[], me: string | null, perSend: number): CrownLine {
  const walls = layers.filter((l) => l.unitKind === 'wall');
  const tally = new Map<string, { name: string; walls: number }>();
  for (const w of walls) {
    const h = w.holder;
    if (!h || h.character) continue;
    const row = tally.get(h.userId);
    if (row) row.walls += 1;
    else tally.set(h.userId, { name: nameOf(h.displayName), walls: 1 });
  }
  const count = Math.max(0, ...[...tally.values()].map((r) => r.walls));
  const holders = [...tally].filter(([, r]) => r.walls === count && count > 0).map(([userId, r]) => ({ userId, name: userId === me ? 'You' : r.name }));
  const mine = me === null ? null : (tally.get(me)?.walls ?? 0);

  let sends: number | null = null;
  let behind: number | null = null;
  let runnerUp: string | null = null;
  if (me !== null && mine !== null && holders.length > 0) {
    const wearAlone = holders.length === 1 && holders[0]!.userId === me;
    if (wearAlone) {
      let runner: { name: string; walls: number } | null = null;
      for (const [id, r] of tally) if (id !== me && (!runner || r.walls > runner.walls)) runner = r;
      if (runner) {
        behind = count - runner.walls;
        runnerUp = runner.name;
      }
    } else {
      sends = sendsToCrown(walls, holders.map((h) => h.userId), count, me, mine, perSend);
    }
  }
  return { holders, count, mine, sendsToCrown: sends, behind, runnerUp, youHold: me !== null && holders.some((h) => h.userId === me) };
}

export function crownText(line: CrownLine): { left: string; right: string | null } {
  const { holders, count, mine, sendsToCrown: sends, behind, runnerUp, youHold } = line;
  const signedIn = mine !== null;
  if (holders.length === 0) return { left: 'Crown open', right: signedIn ? '1 send takes a wall' : null };
  if (!signedIn) return { left: leftText(holders, count), right: null };

  const wearAlone = youHold && holders.length === 1;
  if (wearAlone) {
    const right = runnerUp === null || behind === null ? null : `${runnerUp} is ${behind} ${behind === 1 ? 'wall' : 'walls'} behind`;
    return { left: `You wear the crown · ${count}`, right };
  }
  const left = leftText(holders, count);
  if (mine === 0) return { left, right: 'You: take your first wall' };
  if (sends === null) return { left, right: `You ${mine}` };
  return { left, right: `You ${mine} · ${sends} ${sends === 1 ? 'send' : 'sends'} to it` };
}

function leftText(holders: CrownLine['holders'], count: number): string {
  const label = (h: CrownLine['holders'][number]) => h.name;
  if (holders.length === 1) return `Crown ${label(holders[0]!)} · ${count}`;
  if (holders.length === 2) return `Crown ${label(holders[0]!)} and ${label(holders[1]!)} · ${count}`;
  return `Crown ${label(holders[0]!)} and ${holders.length - 1} others · ${count}`;
}
