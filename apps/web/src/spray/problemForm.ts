// The details of a problem as the setter types them: a pure reducer and the checks that run before anything is sent, so a refusal
// reads as a fix to make and never as "check your connection".
import {
  SPRAY_FOOT_RULE_TEXT_MAX,
  SPRAY_PROBLEM_TAGS_MAX,
  SprayProblemDescSchema,
  SprayProblemNameSchema,
  hasLink,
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
    case 'description':
      return { ...f, description: a.value };
    case 'tag':
      if (f.tags.includes(a.value)) return { ...f, tags: f.tags.filter((t) => t !== a.value) };
      return f.tags.length >= SPRAY_PROBLEM_TAGS_MAX ? f : { ...f, tags: [...f.tags, a.value] };
  }
}

export type Issue = 'name' | 'description' | 'foot' | 'link';
const footWords = (f: Form): string => f.footText.trim();

/** The first thing wrong with the details, or null. The same rules as the worker. */
export function formIssue(f: Form): Issue | null {
  if (!SprayProblemNameSchema.safeParse(f.name).success) return 'name';
  if (!SprayProblemDescSchema.safeParse(f.description).success) return 'description';
  if (f.footKey === 'custom' && (footWords(f).length === 0 || footWords(f).length > SPRAY_FOOT_RULE_TEXT_MAX)) return 'foot';
  if (hasLink(f.name) || hasLink(f.description) || (f.footKey === 'custom' && hasLink(f.footText))) return 'link';
  return null;
}

export const issueLine = (i: Issue): string =>
  ({
    name: 'Give it a name, 40 characters at most.',
    description: 'The description can be 500 characters at most.',
    foot: 'Write your foot rule in 30 characters or fewer.',
    link: "Links aren't allowed in problems.",
  })[i];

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
