// The details of a problem as the setter types them: a pure reducer and the checks that run before anything is sent, so a refusal
// reads as a fix to make and never as "check your connection".
import {
  SPRAY_PROBLEM_TAGS_MAX,
  textProblem,
  randomProblemName,
  type FootRuleKey,
  type SprayProblem,
  type SprayProblemCreate,
  type SprayProblemPatch,
} from '@vekt/shared';

export type Form = { name: string; grade: number | null; footKey: FootRuleKey; footText: string; tags: string[]; description: string };
export type FormAction =
  | { type: 'name'; value: string }
  | { type: 'random'; rand: () => number }
  | { type: 'grade'; value: number | null }
  | { type: 'footKey'; value: FootRuleKey }
  | { type: 'footText'; value: string }
  | { type: 'preset'; label: string }
  | { type: 'tag'; value: string }
  | { type: 'description'; value: string };

export const initForm = (p: SprayProblem | null): Form =>
  p
    ? { name: p.name, grade: p.grade, footKey: p.footRule.key as FootRuleKey, footText: p.footRule.text ?? '', tags: [...p.tags], description: p.description ?? '' }
    : { name: '', grade: null, footKey: 'marked', footText: '', tags: [], description: '' };

export function form(f: Form, a: FormAction): Form {
  switch (a.type) {
    case 'name':
      return { ...f, name: a.value };
    case 'random':
      return { ...f, name: randomProblemName(a.rand) };
    case 'grade':
      return { ...f, grade: a.value };
    case 'footKey':
      return { ...f, footKey: a.value };
    case 'footText':
      return { ...f, footText: a.value };
    case 'preset':
      // A gym preset is stored as the problem's own words, so removing the preset later changes nothing.
      return { ...f, footKey: 'custom', footText: a.label };
    case 'description':
      return { ...f, description: a.value };
    case 'tag':
      if (f.tags.includes(a.value)) return { ...f, tags: f.tags.filter((t) => t !== a.value) };
      return f.tags.length >= SPRAY_PROBLEM_TAGS_MAX ? f : { ...f, tags: [...f.tags, a.value] };
  }
}

/** The gym preset a custom foot rule reads as, if any. Case and outer spaces don't matter, as in the worker's filter. */
export const presetOf = (f: Form, presets: { id: string; label: string }[]): { id: string; label: string } | null =>
  f.footKey === 'custom' ? (presets.find((p) => p.label.trim().toLowerCase() === f.footText.trim().toLowerCase()) ?? null) : null;

export type Issue = 'name_empty' | 'name_long' | 'name_chars' | 'description_long' | 'description_chars' | 'foot_empty' | 'foot_long' | 'foot_chars' | 'link';

const KIND = { empty: 'empty', too_long: 'long', bidi: 'chars', control: 'chars', marks: 'chars', unreadable: 'chars', link: 'link' } as const;
const issueOf = (field: 'name' | 'description' | 'foot', value: string): Issue | null => {
  const r = textProblem(field === 'foot' ? 'footRule' : field, value);
  if (r === null) return null;
  const k = KIND[r];
  return k === 'link' ? 'link' : (`${field}_${k}` as Issue);
};

/** The first thing wrong with the details, or null. Uses the worker's own text rules (`textProblem`), so the two agree. */
export function formIssue(f: Form): Issue | null {
  const found = issueOf('name', f.name) ?? issueOf('description', f.description) ?? (f.footKey === 'custom' ? issueOf('foot', f.footText) : null);
  if (found === 'link') return 'link';
  return found;
}

export const issueLine = (i: Issue): string =>
  ({
    name_empty: 'Give it a name.',
    name_long: 'The name is too long: 40 characters at most.',
    name_chars: 'The name has symbols or hidden characters the app can\'t keep. Remove them.',
    description_long: 'The description is too long: 500 characters at most.',
    description_chars: 'The description has symbols or hidden characters the app can\'t keep. Remove them.',
    foot_empty: 'Write your foot rule, or pick one of the others.',
    foot_long: 'Your foot rule is too long: 30 characters at most.',
    foot_chars: 'Your foot rule has symbols or hidden characters the app can\'t keep. Remove them.',
    link: "Links aren't allowed in problems.",
  })[i];

const footWords = (f: Form): string => f.footText.trim();
const footRuleOf = (f: Form): SprayProblemCreate['footRule'] => (f.footKey === 'custom' ? { key: 'custom', text: footWords(f) } : { key: f.footKey });
const descriptionOf = (f: Form): string | null => (f.description.trim() === '' ? null : f.description.trim());

export function formCreate(f: Form, id: string, status: 'draft' | 'published', holds: SprayProblemCreate['holds']): SprayProblemCreate {
  return { id, name: f.name.trim(), grade: f.grade, footRule: footRuleOf(f), description: descriptionOf(f), tags: f.tags, status, holds };
}

/** Only what differs from the saved problem. Empty when nothing does. */
export function formPatch(f: Form, p: SprayProblem): Omit<SprayProblemPatch, 'baseVersion'> {
  const out: Omit<SprayProblemPatch, 'baseVersion'> = {};
  if (f.name.trim() !== p.name) out.name = f.name.trim();
  if (f.grade !== p.grade) out.grade = f.grade;
  const rule = footRuleOf(f);
  if (rule.key !== p.footRule.key || (rule.text ?? null) !== (p.footRule.text ?? null)) out.footRule = rule;
  if (descriptionOf(f) !== p.description) out.description = descriptionOf(f);
  if (f.tags.length !== p.tags.length || f.tags.some((t, i) => t !== p.tags[i])) out.tags = f.tags;
  return out;
}

export const formDirty = (f: Form, p: SprayProblem): boolean => Object.keys(formPatch(f, p)).length > 0;
