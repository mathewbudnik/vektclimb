// What a send did, for the climb page with the game on (territory-core plan, step 1): XP and one line about the
// wall, from the server's answer and nothing else. Pure, so the wording is tested here.
import { withThe, type LayerStateDTO, type LogReason } from '@vekt/shared';
import { sendsToTake } from '../map/race';
import { noteStatus } from '../log/tickView';
import type { LogOutcome } from '../log/useLogQueue';

export type SendResult = {
  /** XP the server paid for this log, bounties included; null when it didn't say (a replayed answer). */
  xp: number | null;
  /** What the send did to the wall; null when the notice under it already says why it took nothing. */
  line: string | null;
  /** The send took the wall from a real climber: the capture moment plays. */
  took: boolean;
};

/** Reasons the page's notices already explain in full; the line stays out of their way. */
const NOTICED: readonly (LogReason | undefined)[] = ['unverified', 'stale', 'outside_hours', 'held'];

const sends = (n: number) => `${n} ${n === 1 ? 'send' : 'sends'}`;
const nameOf = (p: { displayName: string; character?: boolean }) => `${p.displayName.trim() || 'Someone'}${p.character ? ' (game character)' : ''}`;

function wallLine(layer: LayerStateDTO, wall: string, me: string, perSend: number): string | null {
  const holder = layer.holder;
  if (!holder) return null;
  const live = (id: string) => layer.standings.find((s) => s.userId === id)?.live;
  if (holder.userId === me) {
    const mine = live(me) ?? 0;
    const next = layer.standings.filter((s) => s.userId !== me && s.live > 0).sort((a, b) => b.live - a.live)[0];
    if (!next) return `You hold ${wall}`;
    return `You hold ${wall} · ${nameOf(next)} needs ${sends(Math.max(1, sendsToTake(mine, next.live, perSend)))}`;
  }
  const mine = live(me);
  if (mine === undefined) return `${nameOf(holder)} holds ${wall}`;
  const n = Math.max(1, sendsToTake(live(holder.userId) ?? 0, mine, perSend));
  return `${n} more ${n === 1 ? 'send takes' : 'sends take'} ${wall} from ${nameOf(holder)}`;
}

export function sendResult(outcome: LogOutcome | undefined, at: { wallId: string; wallName: string; me: string; perSend: number }): SendResult | null {
  if (outcome?.status !== 'synced' || outcome.accepted.length === 0) return null;
  const { accepted } = outcome;
  const xpKnown = accepted.every((a) => a.xp !== undefined);
  const xp = xpKnown ? accepted.reduce((s, a) => s + (a.xp ?? 0), 0) + (outcome.bounties ?? []).reduce((s, b) => s + b.xp, 0) : null;
  const wall = withThe(at.wallName);
  const take = outcome.takes?.find((t) => t.wallId === at.wallId);
  if (take) return { xp, line: `You took ${wall} from ${take.from.name.trim() || 'Someone'}`, took: true };
  const note = noteStatus(accepted);
  if (note) return { xp, line: accepted.every((a) => NOTICED.includes(a.reason)) ? null : note.detail, took: false };
  const layer = outcome.walls?.find((l) => l.unit === at.wallId);
  return { xp, line: layer ? wallLine(layer, wall, at.me, at.perSend) : null, took: false };
}
