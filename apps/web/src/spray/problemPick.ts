// The hold picker's state: which holds have which role, and what a tap does. Pure, so the rules are tested without a screen.
// A tap acts at once. A second tap on the same hold within DOUBLE_TAP_MS puts it back as it was before the first tap, then makes it
// a foot, so the first tap's effect never waits and a double-tap leaves the same state as one `setRole(id, 'foot')`.
import {
  SPRAY_PROBLEM_FINISHES_MAX,
  SPRAY_PROBLEM_HOLDS_MAX,
  SPRAY_PROBLEM_STARTS_MAX,
  checkRoles,
  roleCounts,
  type RoleProblem,
  type SprayRole,
} from '@vekt/shared';

export const DOUBLE_TAP_MS = 350;

type Roles = ReadonlyMap<string, SprayRole>;
export type Notice = 'start_full' | 'finish_full' | 'too_many';
export type PickState = {
  roles: Roles;
  active: SprayRole;
  chosen: string | null;
  /** The last tap: the hold, when, and the roles as they were before it. */
  last: { id: string; t: number; before: Roles } | null;
  notice: Notice | null;
  /** "Number the holds": the numbers are the order of `roles`, so removing one never leaves a gap. */
  numbered: boolean;
};
export type PickAction =
  | { type: 'tap'; id: string; t: number }
  | { type: 'active'; role: SprayRole }
  | { type: 'choose'; id: string | null }
  | { type: 'setRole'; id: string; role: SprayRole | null }
  | { type: 'drop'; ids: string[] }
  | { type: 'number'; on: boolean }
  | { type: 'load'; holds: { id: string; role: SprayRole; removed: boolean; n?: number }[] };

export const initPick = (): PickState => ({ roles: new Map(), active: 'hand', chosen: null, last: null, notice: null, numbered: false });

/** `id` given `role` (or removed for null): the new roles, or the notice for the limit it would break. */
function assign(roles: Roles, id: string, role: SprayRole | null): { roles: Roles } | { notice: Notice } {
  const had = roles.get(id);
  if (role === null) {
    if (had === undefined) return { roles };
    const next = new Map(roles);
    next.delete(id);
    return { roles: next };
  }
  if (had === role) return { roles };
  const n = roleCounts([...roles.values()].map((r) => ({ r })));
  if (role === 'start' && n.start >= SPRAY_PROBLEM_STARTS_MAX) return { notice: 'start_full' };
  if (role === 'finish' && n.finish >= SPRAY_PROBLEM_FINISHES_MAX) return { notice: 'finish_full' };
  if (had === undefined && roles.size >= SPRAY_PROBLEM_HOLDS_MAX) return { notice: 'too_many' };
  const next = new Map(roles);
  next.set(id, role);
  return { roles: next };
}

export function pick(s: PickState, a: PickAction): PickState {
  switch (a.type) {
    case 'active':
      return { ...s, active: a.role, last: null, notice: null };
    case 'number':
      return { ...s, numbered: a.on, last: null, notice: null };
    case 'choose':
      return { ...s, chosen: a.id };
    case 'setRole': {
      const r = assign(s.roles, a.id, a.role);
      return 'notice' in r ? { ...s, last: null, notice: r.notice } : { ...s, roles: r.roles, last: null, notice: null };
    }
    case 'drop': {
      const gone = a.ids.filter((i) => s.roles.has(i));
      if (gone.length === 0) return s;
      const roles = new Map(s.roles);
      for (const i of gone) roles.delete(i);
      return { ...s, roles, chosen: s.chosen !== null && gone.includes(s.chosen) ? null : s.chosen, last: null, notice: null };
    }
    case 'load': {
      const roles = new Map<string, SprayRole>();
      const live = a.holds.filter((h) => !h.removed).sort((x, y) => (x.n ?? Infinity) - (y.n ?? Infinity) || 0);
      for (const h of live) roles.set(h.id, h.role);
      return { ...s, roles, chosen: null, last: null, notice: null, numbered: a.holds.some((h) => h.n !== undefined) };
    }
    case 'tap': {
      if (s.last && s.last.id === a.id && a.t - s.last.t <= DOUBLE_TAP_MS) {
        const r = assign(s.last.before, a.id, 'foot');
        return 'notice' in r ? { ...s, roles: s.last.before, last: null, notice: r.notice } : { ...s, roles: r.roles, last: null, notice: null };
      }
      // The same role again unpicks; any other role replaces the one it has.
      const r = assign(s.roles, a.id, s.roles.get(a.id) === s.active ? null : s.active);
      const last = { id: a.id, t: a.t, before: s.roles };
      return 'notice' in r ? { ...s, last, notice: r.notice } : { ...s, roles: r.roles, last, notice: null };
    }
  }
}

/** How many of a loaded problem's holds are no longer on the wall (and are left out). */
export const loadDropped = (holds: { removed: boolean }[]): number => holds.filter((h) => h.removed).length;

export const pickedHolds = (s: PickState): { h: string; r: SprayRole; n?: number }[] => [...s.roles].map(([h, r], i) => (s.numbered ? { h, r, n: i + 1 } : { h, r }));
export const pickProblem = (s: PickState): RoleProblem | null => checkRoles(pickedHolds(s));
export const pickCounts = (s: PickState): Record<SprayRole, number> => roleCounts(pickedHolds(s));
