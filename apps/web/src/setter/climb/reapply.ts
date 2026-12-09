// When someone else saved a climb first (409 stale), the setter's own changes are put back on top of the fresh climb
// instead of being thrown away: every field they changed since they opened it takes their value, every other field
// takes the fresh one, and the version is the fresh one, so saving again goes through.
import type { ClimbEdit, SetterClimb } from '@vekt/shared';
import { editOf } from '../api';

export function reapply(base: SetterClimb, edit: ClimbEdit, fresh: SetterClimb): ClimbEdit {
  const was = editOf(base);
  const out: Record<string, unknown> = { ...editOf(fresh) };
  for (const k of Object.keys(edit) as (keyof ClimbEdit)[]) {
    if (k === 'version') continue;
    if (JSON.stringify(edit[k]) !== JSON.stringify(was[k])) out[k] = edit[k];
  }
  // A spot is on a wall: one picked on the wall they moved the climb away from means nothing on the new one.
  if (fresh.wallId !== base.wallId && out.wallId === fresh.wallId) out.pin = fresh.pin;
  return out as ClimbEdit;
}
