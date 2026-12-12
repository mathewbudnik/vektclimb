// A copy of an unsaved problem kept on this phone when a save is refused because the person is signed out, so signing in again
// doesn't lose the picks and the details. One entry per screen: `new:<wallId>` or `edit:<problemId>`.
import type { SprayRole } from '@vekt/shared';
import type { Form } from './problemForm';

export type Backup = { form: Form; picks: { h: string; r: SprayRole; n?: number }[] };
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const keyOf = (scope: string) => `vekt.spray.problem.${scope}`;
const store = (s?: Store): Store | null => {
  try {
    return s ?? (typeof localStorage === 'undefined' ? null : localStorage);
  } catch {
    return null;
  }
};

export function writeBackup(scope: string, b: Backup, s?: Store): void {
  try {
    store(s)?.setItem(keyOf(scope), JSON.stringify(b));
  } catch {
    // Private mode or full: the work stays on the screen.
  }
}

export function readBackup(scope: string, s?: Store): Backup | null {
  try {
    const raw = store(s)?.getItem(keyOf(scope));
    if (!raw) return null;
    const o = JSON.parse(raw) as Partial<Backup> | null;
    return o && typeof o.form === 'object' && o.form !== null && Array.isArray(o.picks) ? (o as Backup) : null;
  } catch {
    return null;
  }
}

export function clearBackup(scope: string, s?: Store): void {
  try {
    store(s)?.removeItem(keyOf(scope));
  } catch {
    // Nothing to clear.
  }
}
