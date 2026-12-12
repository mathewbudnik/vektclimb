// What pressing Save does, apart from the screen: which fields go in the request, never two requests at once, and what counts as
// unsaved work. Pure or with the calls handed in, so each rule is tested without a screen.
import type { SprayProblem, SprayProblemCreate, SprayProblemPatch, SprayRole } from '@vekt/shared';
import { GYM_TZ } from '../feed/cards/parts';
import { gymToday } from '../log/checkIn';
import type { PendingLog } from './logQueue';
import { formCreate, formDirty, formPatch, initForm, type Form } from './problemForm';

export type SaveKind = 'draft' | 'publish' | 'changes';
type Pick = { h: string; r: SprayRole; n?: number };
export type SaveActions = {
  create: (wallId: string, body: SprayProblemCreate) => Promise<SprayProblem>;
  patch: (id: string, body: SprayProblemPatch) => Promise<SprayProblem>;
};
export type SaveInput = {
  problem: SprayProblem | null;
  form: Form;
  picked: Pick[];
  /** The picks differ from the ones the screen opened with. Holds are sent only then. */
  holdsChanged: boolean;
  kind: SaveKind;
  photoId: string;
  newId: string;
  wallId: string;
  /** The version someone else saved, to save over it. */
  baseVersion?: number;
  /** "Save mine over it": every editable field as typed, not only what differs from the (stale) problem. */
  overwrite?: boolean;
};

type Fields = Omit<SprayProblemPatch, 'baseVersion'>;

export function composePatch(i: SaveInput): Fields {
  const { problem, form: f } = i;
  if (!problem) return {};
  const out: Fields = i.overwrite ? { ...allFields(f) } : formPatch(f, problem);
  if (i.holdsChanged) Object.assign(out, { holds: i.picked, photoId: i.photoId });
  if (i.kind === 'publish' && problem.status === 'draft') out.status = 'published';
  return out;
}

function allFields(f: Form): Fields {
  const { name, grade, footRule, description, tags } = formCreate(f, '', 'draft', []);
  return { name, grade, footRule, description, tags };
}

/** One request: a create for a new problem, else a patch of `composePatch`. No request, and the problem back, when nothing changed. */
export async function runSave(i: SaveInput, actions: SaveActions): Promise<SprayProblem> {
  if (!i.problem) return actions.create(i.wallId, { ...formCreate(i.form, i.newId, i.kind === 'publish' ? 'published' : 'draft', i.picked), photoId: i.photoId });
  const patch = composePatch(i);
  if (Object.keys(patch).length === 0) return i.problem;
  return actions.patch(i.problem.id, { baseVersion: i.baseVersion ?? i.problem.version, ...patch });
}

/** Runs a job unless one is already out. Resolves true if it ran, false if it was skipped; a failure reopens the door. */
export function makeOnce(): (job: () => Promise<unknown>) => Promise<boolean> {
  let busy = false;
  return async (job) => {
    if (busy) return false;
    busy = true;
    try {
      await job();
      return true;
    } finally {
      busy = false;
    }
  };
}

const key = (h: Pick) => `${h.h}:${h.r}:${h.n ?? ''}`;
export const holdsChanged = (picked: Pick[], initial: Pick[], canPick: boolean): boolean =>
  canPick && (picked.length !== initial.length || picked.map(key).sort().join() !== initial.map(key).sort().join());

export function isDirty(i: { problem: SprayProblem | null; form: Form; picked: Pick[]; initialPicks: Pick[]; canPick: boolean }): boolean {
  if (!i.problem) return i.picked.length > 0 || JSON.stringify(i.form) !== JSON.stringify(initForm(null));
  return holdsChanged(i.picked, i.initialPicks, i.canPick) || formDirty(i.form, i.problem);
}

/**
 * The send `I sent it` puts on the phone's log queue: one send for the gym's day of the tap, no tries, on the problem just saved. Only a publish with the
 * switch on makes one; a draft or a change to a published problem never does.
 */
export function sentItLog(i: { kind: SaveKind; sentIt: boolean; saved: SprayProblem; userId: string; clientId: string; now: number }): PendingLog | null {
  if (i.kind !== 'publish' || !i.sentIt || i.saved.status !== 'published') return null;
  return { userId: i.userId, problemId: i.saved.id, body: { clientId: i.clientId, result: 'send', day: gymToday(GYM_TZ, i.now) }, at: i.now };
}

/**
 * Gets the `I sent it` send to the server: through the phone's queue when storage works, else straight to the network.
 * 'unsaved' when neither held it, so the screen can say so.
 */
export async function deliverSentIt(
  log: PendingLog,
  queue: { put: (p: PendingLog) => Promise<void>; flush: (userId: string) => Promise<void> },
  post: (problemId: string, body: PendingLog['body']) => Promise<unknown>,
): Promise<'sent' | 'unsaved'> {
  try {
    await queue.put(log);
    await queue.flush(log.userId);
    return 'sent';
  } catch {
    try {
      await post(log.problemId, log.body);
      return 'sent';
    } catch {
      return 'unsaved';
    }
  }
}
