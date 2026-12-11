// What a climber narrows a wall's problems by, and the per-wall memory of it. Pure: no React, no game wording.
// The search, the setter, the hold and the list are per visit: they are never stored.
import { MAX_BOULDER_GRADE, SPRAY_BROWSE_SORTS, SPRAY_BROWSE_TAGS_MAX, SPRAY_FOOT_RULES, type SprayBrowseFoot, type SprayBrowseQuery } from '@vekt/shared';

export type BrowseState = Omit<SprayBrowseQuery, 'cursor'>;

export const DEFAULT_BROWSE: BrowseState = { view: 'all', sort: 'new', gmin: null, gmax: null, vq: true, foot: null, tags: [], setter: null, q: null, sent: null, liked: false, hold: null, bench: false, saved: false, inList: null };

const PREFIX = 'vekt.spray.browse.';
/** Per wall and per player, so a shared phone never shows one climber the other's filters. */
const keyFor = (wallId: string, userId?: string) => `${PREFIX}${userId ? `${userId}.` : ''}${wallId}`;

/** What is stored: everything but the search and the setter. */
const kept = (s: BrowseState) => ({ view: s.view, sort: s.sort, gmin: s.gmin, gmax: s.gmax, vq: s.vq, foot: s.foot, tags: s.tags, sent: s.sent, liked: s.liked, bench: s.bench, saved: s.saved });

const grade = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= MAX_BOULDER_GRADE ? v : null);
const BUILT_IN = Object.keys(SPRAY_FOOT_RULES);

export type KnownOptions = {
  /** The gym's preset ids. `null` while they have not loaded: a stored preset is kept until they do. */
  presets: string[] | null;
  tags: readonly string[];
};

function parse(raw: unknown, known: KnownOptions): BrowseState {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return DEFAULT_BROWSE;
  const o = raw as Record<string, unknown>;
  let gmin = grade(o.gmin);
  let gmax = grade(o.gmax);
  if (gmin !== null && gmax !== null && gmin > gmax) [gmin, gmax] = [gmax, gmin];
  const foot = typeof o.foot === 'string' ? o.foot : null;
  const footOk = foot !== null && (BUILT_IN.includes(foot) || (foot.startsWith('p:') && (known.presets === null || known.presets.includes(foot.slice(2)))));
  const tags = Array.isArray(o.tags) ? o.tags.filter((t): t is string => typeof t === 'string' && known.tags.includes(t)) : [];
  return {
    view: o.view === 'mine' ? 'mine' : 'all',
    sort: (SPRAY_BROWSE_SORTS as readonly unknown[]).includes(o.sort) ? (o.sort as BrowseState['sort']) : 'new',
    gmin,
    gmax,
    vq: typeof o.vq === 'boolean' ? o.vq : gmin === null && gmax === null,
    foot: footOk ? (foot as SprayBrowseFoot) : null,
    tags: [...new Set(tags)].slice(0, SPRAY_BROWSE_TAGS_MAX),
    setter: null,
    q: null,
    sent: o.sent === 'sent' || o.sent === 'unsent' ? o.sent : null,
    liked: o.liked === true,
    hold: null,
    bench: o.bench === true,
    saved: o.saved === true,
    inList: null,
  };
}

// Storage can be blocked (private windows, cleared site data), so every access is wrapped.
export function readBrowse(wallId: string, known: KnownOptions, userId?: string): BrowseState {
  try {
    const text = localStorage.getItem(keyFor(wallId, userId));
    return text === null ? DEFAULT_BROWSE : parse(JSON.parse(text), known);
  } catch {
    return DEFAULT_BROWSE;
  }
}

export function writeBrowse(wallId: string, s: BrowseState, userId?: string): void {
  try {
    const empty = JSON.stringify(kept(s)) === JSON.stringify(kept(DEFAULT_BROWSE));
    if (empty) localStorage.removeItem(keyFor(wallId, userId));
    else localStorage.setItem(keyFor(wallId, userId), JSON.stringify(kept(s)));
  } catch {
    // Not remembered; the choice still holds for this visit.
  }
}

/** Sign-out: every remembered filter on this phone goes. */
export function clearStoredBrowse(): void {
  try {
    const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).filter((k): k is string => k !== null && k.startsWith(PREFIX));
    for (const k of keys) localStorage.removeItem(k);
  } catch {
    // Storage blocked: nothing was kept.
  }
}

/** How many narrowing choices are on: the grade range (or V? out), the foot rule, the styles, the setter, sent or not sent, liked only, a hold, benchmarks only, saved only and a list, once each. */
export const activeCount = (s: BrowseState): number =>
  [s.gmin !== null || s.gmax !== null || !s.vq, s.foot !== null, s.tags.length > 0, s.setter !== null, s.sent !== null, s.liked, s.hold !== null, s.bench, s.saved, s.inList !== null].filter(Boolean).length;

/** Every narrowing choice dropped; the view and the sort stay. */
export const clearedBrowse = (s: BrowseState): BrowseState => ({ ...DEFAULT_BROWSE, view: s.view, sort: s.sort });

/**
 * A new grade range. `V?` goes out when a range is first set and comes back when it is cleared, as on the map;
 * a choice made while a range is on is left alone. A reversed range is put the right way round.
 */
export function setGrade(s: BrowseState, gmin: number | null, gmax: number | null): BrowseState {
  if (gmin !== null && gmax !== null && gmin > gmax) [gmin, gmax] = [gmax, gmin];
  const had = s.gmin !== null || s.gmax !== null;
  const has = gmin !== null || gmax !== null;
  return { ...s, gmin, gmax, vq: has === had ? s.vq : !has };
}
