// The capture moment's words (Crown step 2): what a send took from a real climber, as facts. Pure, so the
// rules are tested here and CaptureMoment only lays them out.
import { withThe, type InkId } from '@vekt/shared';
import { sendsToTake } from '../map/race';
import type { LogOutcome } from './useLogQueue';

const DAY = 86_400_000;

export type CaptureView = {
  title: { wall: string; from: string };
  fromId: string;
  fromInk: InkId | null;
  held: string | null;
  mine: number;
  theirs: number;
  holding: number | null;
  takeBack: string;
  also: { wallId: string; line: string }[];
};

const heldFor = (from: string, heldSince: number | null, now: number): string | null => {
  if (heldSince === null) return null;
  const days = Math.max(0, Math.floor((now - heldSince) / DAY));
  if (days === 0) return `${from} held it since today`;
  return `${from} held it ${days} ${days === 1 ? 'day' : 'days'}`;
};

/**
 * The capture moment for a log, or null. It shows only when the server's answer took this run's own wall from
 * someone: a flush can carry older queued sends that took other walls, and those are only "Also took" rows.
 */
export function captureView(
  run: { wallId: string; wallName: string; holding?: number },
  outcome: LogOutcome | undefined,
  perSend: number,
  now: number,
  wallNames: (id: string) => string,
): CaptureView | null {
  if (outcome?.status !== 'synced' || !outcome.takes) return null;
  const head = outcome.takes.find((t) => t.wallId === run.wallId);
  if (!head) return null;
  const from = head.from.name;
  const also = outcome.takes.filter((t) => t.wallId !== run.wallId).map((t) => ({ wallId: t.wallId, line: `Also took ${withThe(wallNames(t.wallId))}` }));
  const k = Math.max(1, sendsToTake(head.mine, head.theirs, perSend));
  return {
    title: { wall: withThe(run.wallName), from },
    fromId: head.from.userId,
    fromInk: head.from.ink ?? null,
    held: heldFor(from, head.heldSince, now),
    mine: head.mine,
    theirs: head.theirs,
    takeBack: `${from} needs ${k} ${k === 1 ? 'send' : 'sends'} to take it back.`,
    also,
    // Every wall this log took counts: the headline and the also rows.
    holding: run.holding === undefined ? null : run.holding + 1 + also.length,
  };
}
