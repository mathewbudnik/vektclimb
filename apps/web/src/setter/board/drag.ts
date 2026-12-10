// Drag and drop on the setting-day board: what a drop means (pure), and how it is carried out through the same actions the buttons use.
import { SETTER_STATUS, type SetterClimb, type SetterDay } from '@vekt/shared';
import { placed } from './board';

type DayWall = SetterDay['walls'][number];

export type DragSource = { kind: 'pool'; climbId: string } | { kind: 'slot'; climbId: string; stretch: number; pos: number };
export type DropTarget = { stretch: number; pos: number };
/** `claim`: the stretch is open, so the caller claims it first. */
export type DropPlan =
  | { do: 'none' }
  | { do: 'take'; climbId: string; stretch: number; pos: number; claim?: true }
  | { do: 'move'; climbId: string; pos: number }
  | { do: 'transfer'; climbId: string; fromStretch: number; stretch: number; pos: number; claim?: true }
  | { do: 'refuse'; reason: string };

/** A press this long without moving starts a drag. */
export const HOLD_MS = 250;
/** A mouse or pen moving this far starts one at once. A finger never does: a move there is a scroll. */
export const MOVE_PX = 8;
export const startsOnMove = (pointerType: string, distance: number): boolean => pointerType !== 'touch' && distance >= MOVE_PX;

const NONE: DropPlan = { do: 'none' };
const refuse = (reason: string): DropPlan => ({ do: 'refuse', reason });

/**
 * What dropping `src` on `dst` does on this wall. Only the caller's own placed climbs can be picked up, and a slot only goes into
 * a stretch the caller holds (or one that is open, which is claimed first): the worker takes and moves only inside your own stretch.
 * Inside a stretch a drop on an occupied place is a move, and the worker swaps the two.
 */
export function planDrop(wall: DayWall, me: string, admin: boolean, src: DragSource, dst: DropTarget): DropPlan {
  if (!wall.set || wall.set.status !== 'pending') return NONE;
  const stretch = wall.stretches.find((s) => s.n === dst.stretch);
  if (!stretch || !Number.isInteger(dst.pos) || dst.pos < 0 || dst.pos >= wall.stretchSize) return NONE;
  const climb = wall.set.climbs.find((c) => c.id === src.climbId && !c.stripped);
  if (!climb) return NONE;
  if (src.kind === 'pool' ? climb.claimedBy !== null : climb.claimedBy !== me || climb.stretch !== src.stretch || climb.pos !== src.pos) return NONE;
  if (src.kind === 'slot' && src.stretch === dst.stretch && src.pos === dst.pos) return NONE;
  if (stretch.staffId !== null && stretch.staffId !== me) return refuse(admin ? 'Release that stretch first, then take it.' : 'That stretch is someone else’s.');
  if (src.kind === 'slot' && src.stretch === dst.stretch) return { do: 'move', climbId: src.climbId, pos: dst.pos };
  if (placed(wall, dst.stretch)[dst.pos]) return refuse('That place is taken.');
  // A transfer is a release then a take, and a release resets the climb to planned and clears its tags and spot.
  if (src.kind === 'slot' && (climb.status !== SETTER_STATUS.NOT_SET || climb.tags.length > 0 || climb.pin !== null)) return refuse('Release it first. Moving it would clear its finish, tags and spot.');
  const claim = stretch.staffId === null ? ({ claim: true } as const) : {};
  if (src.kind === 'pool') return { do: 'take', climbId: src.climbId, stretch: dst.stretch, pos: dst.pos, ...claim };
  return { do: 'transfer', climbId: src.climbId, fromStretch: src.stretch, stretch: dst.stretch, pos: dst.pos, ...claim };
}

/** The board actions a drop uses; each resolves to null when it went through, else the refusal's code (anything else when cancelled). */
export type DropActions = {
  say: (text: string) => void;
  claim: (wall: DayWall, n: number) => Promise<unknown>;
  take: (wall: DayWall, climb: SetterClimb, stretch: number, pos: number, tag: string | null) => Promise<string | null>;
  move: (climb: SetterClimb, pos: number) => Promise<unknown>;
  releaseSlot: (climb: SetterClimb) => Promise<unknown>;
  releaseStretch: (wall: DayWall, n: number) => Promise<unknown>;
};

/** Carries a plan out. A transfer claims first when the stretch is open, so a refusal there moves nothing; it releases, then takes, and if the take fails the climb is in the pool and the board says so. */
export async function applyDrop(plan: DropPlan, wall: DayWall, climb: SetterClimb, on: DropActions): Promise<void> {
  if (plan.do === 'none') return;
  if (plan.do === 'refuse') return on.say(plan.reason);
  if (plan.do === 'move') {
    await on.move(climb, plan.pos);
    return;
  }
  if (plan.claim && (await on.claim(wall, plan.stretch)) !== null) return;
  // A stretch claimed only for this drop goes back if the drop fails; one that already held climbs stays.
  const fresh = plan.claim === true && !wall.set?.climbs.some((c) => !c.stripped && c.stretch === plan.stretch && c.claimedBy !== null);
  const unclaim = async () => fresh && (await on.releaseStretch(wall, plan.stretch)) === null;
  if (plan.do === 'take') {
    if ((await on.take(wall, climb, plan.stretch, plan.pos, null)) !== null && (await unclaim())) on.say('Couldn’t place it. The stretch is open again.');
    return;
  }
  if ((await on.releaseSlot(climb)) !== null) return;
  const code = await on.take(wall, climb, plan.stretch, plan.pos, null);
  if (code === null) return;
  const open = (await unclaim()) ? ' The stretch is open again.' : '';
  // "Back in the pool" only when it is: not when someone else took it, or the plan or wall changed under us.
  if (!NOT_POOL.includes(String(code))) on.say(`Couldn’t move it. It’s back in the pool.${open}`);
  else if (open) on.say(`That slot is no longer free.${open}`);
}

const NOT_POOL = ['taken', 'climb_not_found', 'not_pending', 'use_move'];
