// Plain words for the problem list: its states, the filter sheet, the cards and the gym's foot-rule presets.
import { SPRAY_FOOT_RULES, footRuleLabel, gradeLabelOf, type FootRuleKey, type SprayBrowseSort } from '@vekt/shared';

export const heading = (n: number | null): string => (n === null ? 'Problems' : `Problems · ${n}`);
export const searchLabel = 'Search climbs';
export const clearSearch = 'Clear search';
export const sortLabel = 'Sort';
export const sortLabels: Record<SprayBrowseSort, string> = { new: 'Newest', easy: 'Easiest first', hard: 'Hardest first', activity: 'Recent activity' };

export const filtersButton = (n: number): string => (n > 0 ? `Filter · ${n}` : 'Filter');
export const createClimb = 'Create new climb';
/** On a past version, where the gym's My climbs page doesn't reach. */
export const mineOnly = 'My climbs only';
export const setterChip = (name: string): string => `Set by ${name}`;
export const showCount = (n: number | null): string => (n === null ? 'Show problems' : n === 0 ? 'No problems match' : n === 1 ? 'Show 1 problem' : `Show ${n} problems`);

export const emptyWall = 'No problems on this wall yet.';
export const emptyFilter = 'No problems match these filters.';
export const emptyYours = 'Problems you set on this wall show here.';
export const clearFilters = 'Clear filters';
export const loading = 'Loading problems';
export const loadError = "Couldn't load the problems.";
export const tryAgain = 'Try again';
export const showMore = 'Show more';
export const moreError = "Couldn't load more. Try again.";
export const offlineCached = "You're offline. Showing what was loaded earlier.";
export const offlineMissing = "You're offline. These problems need a connection.";

// Filtering by a hold (S6).
export const holdRow = 'Problems using a hold';
export const pickHold = 'Pick a hold';
export const holdChip = 'Uses the hold you picked';
export const clearHold = 'Clear';
export const pickerTitle = 'Pick a hold';
export const pickerHint = 'Tap a hold on the photo.';
export const pickerShow = 'Show problems using this hold';
export const pickerCancel = 'Cancel';
export const pickerHelp = 'Pinch or use the zoom buttons to zoom. Drag to move around. Tap a hold to pick it. With a keyboard, use Select a hold below.';
export const noHoldsOnPhoto = 'No holds are marked on this photo.';
export const holdPicked = 'Hold picked.';

export const goneLine = (n: number): string => (n === 1 ? '1 hold taken off' : `${n} holds taken off`);
export const draft = 'Draft';
export const hidden = 'Hidden by the gym';
export const anon = 'A climber';

type NameCard = { name: string; grade: number | null; footRule: { key: string; text: string | null }; setter: { name: string } | null; status: 'draft' | 'published'; hidden: boolean; sent?: boolean; sends?: number; benchmark?: boolean };

/** The card's one spoken line. */
export const cardName = (c: NameCard): string =>
  `${c.name}, ${gradeLabelOf(c.grade, 'boulder')}, ${footRuleLabel(c.footRule.key as FootRuleKey, c.footRule.text)}, set by ${c.setter?.name ?? anon}${c.benchmark ? ', benchmark' : ''}${c.status === 'draft' ? ', draft' : ''}${c.hidden ? ', hidden by the gym' : ''}${c.sent ? ', sent by you' : ''}${c.sends ? `, ${c.sends === 1 ? '1 send' : `${c.sends} sends`}` : ''}`;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** `12 Dec`, with the year when it is not this year. */
export function dateLine(ms: number, now: number): string {
  const d = new Date(ms);
  const day = `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return d.getFullYear() === new Date(now).getFullYear() ? day : `${day} ${d.getFullYear()}`;
}

export const prev = 'Previous problem';
export const next = 'Next problem';
export const moreBy = (name: string): string => `More by ${name}`;

export const presetsHeading = 'Foot rules for this gym';
export const presetsBuiltIn = `Always offered: ${Object.values(SPRAY_FOOT_RULES).join(', ')}.`;
export const presetAdd = 'Add';
export const presetInput = 'New foot rule';
export const presetRemoveAsk = (label: string): string => `Remove ${label}? Problems that use it keep their text.`;

const field = (e: unknown, k: 'code' | 'reason'): string => (typeof e === 'object' && e !== null && typeof (e as Record<string, unknown>)[k] === 'string' ? ((e as Record<string, string>)[k] as string) : '');

export function presetError(e: unknown): string {
  const code = field(e, 'code');
  if (code === 'name_taken') return 'This gym already has that foot rule.';
  if (code === 'preset_limit') return 'A gym can have 8 foot rules. Remove one first.';
  if (code === 'rate_limited') return 'Too many changes to foot rules. Try again later.';
  if (code === 'link' || field(e, 'reason') === 'link') return "Links aren't allowed.";
  if (code === 'text_not_allowed') return "That foot rule isn't allowed. Change it and try again.";
  return "Couldn't save. Check your connection and try again.";
}

// Benchmarks, saved and lists in the filter sheet (S7).
export const benchRow = 'Benchmarks only';
export const savedRow = 'Saved only';
export const inListRow = 'In a list';
export const anyList = 'Any list';
export const benchChip = 'Benchmarks';
export const savedChip = 'Saved';
export const inListChip = (name: string): string => `In ${name}`;
export const emptyIn = 'No problems from this list on the current photo. Open the list to see past versions.';
export const emptyBench = 'No benchmarks on the current photo.';
export const openList = 'Open the list';
