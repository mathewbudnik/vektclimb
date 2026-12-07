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

/**
 * Fewest sends so you hold strictly more walls than every other climber. For each final count m, every climber
 * holding more than m-1 walls must be taken down to m-1 (cheapest walls first); the cheapest remaining walls fill the rest.
 */
function sendsToCrown(walls: LayerStateDTO[], me: string, mine: number, perSend: number): number | null {
  const owned = new Map<string, number[]>();
  const rest: number[] = [];
  const all: { owner: string | null; cost: number }[] = [];
  for (const w of walls) {
    if (w.holder?.userId === me) continue;
    const cost = wallCost(w, me, perSend);
    const owner = w.holder && !w.holder.character ? w.holder.userId : null;
    all.push({ owner, cost });
    if (owner) owned.set(owner, [...(owned.get(owner) ?? []), cost]);
  }
  for (const list of owned.values()) list.sort((a, b) => a - b);
  let best: number | null = null;
  for (let m = mine + 1; m <= mine + all.length; m++) {
    let forcedCost = 0;
    let forcedN = 0;
    const left: number[] = [...all.filter((x) => x.owner === null).map((x) => x.cost)];
    for (const list of owned.values()) {
      const forced = Math.max(0, list.length - (m - 1));
      for (let i = 0; i < list.length; i++) {
        if (i < forced) {
          forcedCost += list[i]!;
          forcedN += 1;
        } else left.push(list[i]!);
      }
    }
    const extra = Math.max(0, m - mine - forcedN);
    if (extra > left.length) continue;
    left.sort((a, b) => a - b);
    const cost = forcedCost + left.slice(0, extra).reduce((t, c) => t + c, 0);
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
      sends = sendsToCrown(walls, me, mine, perSend);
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
