import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { SprayHoldSet, SprayProblem, SprayRole, SprayWallPage } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../session';

const noop = () => {};
type Q<T> = { isPending: boolean; isError: boolean; data: T | null | undefined; error: unknown; refetch: () => Promise<{ data: T | null | undefined }> | void };
let wallQ: Q<SprayWallPage>;
let holdsQ: Q<SprayHoldSet>;
let problemQ: Q<SprayProblem>;
let me: { isPending: boolean; isError: boolean; data: { id: string; profileComplete: boolean } | undefined };
let photoUrl: { url: string | null; failed: boolean; retry: () => void };
vi.mock('./useSpray', () => ({ useSprayWall: () => wallQ }));
vi.mock('./useHolds', () => ({ useHolds: () => holdsQ }));
let rules: { data: { canEdit: boolean; presets: { id: string; label: string }[] } | undefined } = { data: undefined };
vi.mock('./useBrowse', () => ({ useFootRules: () => rules }));
vi.mock('./useProblems', () => ({ useProblem: () => problemQ, useProblemActions: () => ({ create: noop, patch: noop }) }));
vi.mock('./usePhotoUrl', () => ({ usePhotoUrl: () => photoUrl }));
vi.mock('../session', async (orig) => ({ ...(await orig<typeof import('../session')>()), useMe: () => me }));
vi.mock('@tanstack/react-router', () => ({ useRouter: () => ({ navigate: noop, history: { back: noop } }), useParams: () => ({}), useBlocker: () => {} }));
// The map-first switch (map/mapFirst.ts): off unless a test turns it on.
const flags = vi.hoisted(() => ({ mapFirst: false }));
vi.mock('../map/mapFirst', async (orig) => ({ ...(await orig<typeof import('../map/mapFirst')>()), mapFirstOn: () => flags.mapFirst }));

const { ProblemSetterView, DetailsStep, CheckStep, ProblemSaveError, stepBefore, stepBackFirst } = await import('./ProblemSetter');
const { initForm } = await import('./problemForm');

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sq = (n: number): [number, number][] => [[0.02 * n, 0.2], [0.02 * n + 0.015, 0.2], [0.02 * n + 0.015, 0.25], [0.02 * n, 0.25]];
const liveHolds = (n: number) => Array.from({ length: n }, (_, i) => ({ id: id(i + 1), points: sq(i + 1) }));
const holdSet = (n = 20, over: Partial<SprayHoldSet> = {}): SprayHoldSet => ({ photoId: 'ph1', width: 2048, height: 1536, version: 3, editable: true, holds: liveHolds(n), ...over });
const page = (over: Partial<SprayWallPage> = {}): SprayWallPage => ({
  gym: { slug: 'sst', name: 'Momentum Silver Street' },
  wall: { id: 'w1', name: '30° wall', angleDeg: 30, symmetric: false, status: 'published', photo: { id: 'ph1', width: 2048, height: 1536, version: 1 } },
  canEdit: false,
  draftPhoto: null,
  angleLocked: true,
  pastCount: 0,
  reset: null,
  ...over,
});
const hold = (n: number, role: SprayRole, removed = false) => ({ id: id(n), role, points: sq(n), removed });
const problem = (over: Partial<SprayProblem> = {}): SprayProblem => ({
  id: 'p1', version: 1, name: 'Quiet Otter', grade: 3, footRule: { key: 'marked', text: null }, description: null, tags: [], status: 'draft',
  createdAt: 1, updatedAt: 1, publishedAt: null,
  wall: { id: 'w1', name: '30° wall', angleDeg: 30 }, gym: { slug: 'sst', name: 'Momentum Silver Street' }, photo: { id: 'ph1', width: 2048, height: 1536, version: 1, current: true, replacedAt: null },
  setter: { userId: 'u1', name: 'Me' }, own: true, canEdit: true, canEditHolds: true, canHide: false, canDelete: true, hidden: false, benchmark: false,
  holds: [hold(1, 'start'), hold(2, 'hand'), hold(3, 'finish')], ...over,
});
// `never` so one helper fits every query: the data is only ever read by the screen under test.
const ready = (data: unknown): Q<never> => ({ isPending: false, isError: false, data: data as never, error: null, refetch: noop });
const html = (props: { wallId?: string; problemId?: string; useGuard?: () => { blocked: boolean; proceed: () => void; stay: () => void } } = { wallId: 'w1' }) =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <ProblemSetterView go={noop} back={<i />} {...props} />
    </QueryClientProvider>,
  );
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ');

beforeEach(() => {
  me = { isPending: false, isError: false, data: { id: 'u1', profileComplete: true } };
  wallQ = ready(page());
  holdsQ = ready(holdSet());
  problemQ = ready(undefined);
  photoUrl = { url: 'blob:abc', failed: false, retry: noop };
  rules = { data: undefined };
  vi.stubGlobal('navigator', { onLine: true });
});

describe('ProblemSetterView states', () => {
  it('signed out, offline, loading, error, missing', () => {
    me = { isPending: false, isError: false, data: undefined };
    expect(text(html())).toContain('Sign in to set a problem.');
    me = { isPending: false, isError: false, data: { id: 'u', profileComplete: true } };
    wallQ = { ...ready(undefined), isError: true, error: new ApiError(401, 'unauthorized') };
    expect(text(html())).toContain('Sign in to set a problem.');
    wallQ = { ...ready(undefined), isError: true, error: new TypeError('Failed to fetch') };
    expect(text(html())).toContain("You're offline.");
    wallQ = { ...ready(undefined), isPending: true };
    expect(html()).toContain('aria-busy');
    wallQ = { ...ready(undefined), isError: true, error: new ApiError(500, 'failed') };
    expect(text(html())).toContain("Couldn't load the spray wall.");
    wallQ = ready(null);
    const h = html();
    expect(h).toContain('data-spray-missing');
    expect(text(h)).toContain("This spray wall isn't available.");
  });
  it('a wall that is not published says so', () => {
    wallQ = ready(page({ canEdit: true, wall: { ...page().wall, status: 'draft' } }));
    expect(text(html())).toContain("This wall isn't open for problems yet.");
  });
  it('fewer than 2 marked holds says to ask the gym', () => {
    holdsQ = ready(holdSet(1));
    expect(text(html())).toContain("This wall has no holds marked yet. Ask the gym's staff to mark them.");
    holdsQ = ready(holdSet(0));
    expect(text(html())).toContain('Ask the gym');
  });
  it('holds loading, failed and missing', () => {
    holdsQ = { ...ready(undefined), isPending: true };
    expect(text(html())).toContain('Loading the holds');
    holdsQ = { ...ready(undefined), isError: true, error: new ApiError(500, 'failed') };
    expect(text(html())).toContain("Couldn't load the holds.");
    holdsQ = ready(null);
    expect(html()).toContain('data-spray-missing');
  });
  it("someone else's problem cannot be edited", () => {
    problemQ = ready(problem({ own: false, canEdit: false }));
    const t = text(html({ problemId: 'p1' }));
    expect(t).toContain('You can only edit problems you set.');
    expect(t).not.toContain('Step 1 of 3');
  });
  it('an edit of a problem that is not there', () => {
    problemQ = ready(null);
    expect(html({ problemId: 'p1' })).toContain('data-spray-missing');
  });
});

describe('ProblemSetterView holds step', () => {
  it('titles the screen and names the step in plain text', () => {
    const t = text(html());
    expect(t).toContain('Set a problem');
    expect(t).toContain('Step 1 of 3: Holds');
  });
  it('uses the edit viewer with touch-none, the picker help line, and every hold drawn faint', () => {
    const h = html();
    const viewer = h.match(/<div[^>]*role="application"[^>]*>/)?.[0] ?? '';
    expect(viewer).toContain('data-photo-viewer="edit"');
    expect(viewer).toContain('touch-none');
    expect(text(h)).toContain('Tap a hold to give it the role you picked. Tap it again to remove it. Double-tap for a foot hold.');
    expect(text(h)).not.toContain('Tap the photo to add a hold');
    expect(h.match(/data-faint="true"/g)).toHaveLength(20);
  });
  it('has the Role chips with counts, Start 0 first, Hand chosen', () => {
    const h = html();
    expect(h).toContain('aria-label="Role"');
    for (const w of ['Start 0', 'Hand 0', 'Foot 0', 'Finish 0']) expect(h).toContain(`>${w}<`);
    expect(h).toMatch(/role="radio"[^>]*aria-checked="true"[^>]*>\s*<span[^>]*>Hand 0</);
  });
  it('has the keyboard picker, a live region, and Next disabled with the reason', () => {
    const h = html();
    expect(h).toContain('Choose a hold');
    expect(h).toContain('data-hold-picker');
    expect(h).toMatch(/<p[^>]*role="status"[^>]*aria-live="polite"/);
    expect(h).toMatch(/<button[^>]*data-next[^>]*\sdisabled=""/);
    expect(text(h)).toContain('Pick at least 2 holds.');
  });
  it('shows the marks and enables Next when editing a valid problem', () => {
    problemQ = ready(problem());
    const h = html({ problemId: 'p1' });
    expect(text(h)).toContain('Edit problem');
    for (const r of ['start', 'hand', 'finish']) expect(h).toContain(`data-role="${r}"`);
    expect(h).not.toMatch(/<button[^>]*data-next[^>]*\sdisabled=""/);
    expect(text(h)).toContain('Start 1');
    expect(text(h)).toContain('Hand 1');
  });
  it('an edit says when holds were taken off the wall and left out', () => {
    problemQ = ready(problem({ holds: [hold(1, 'start'), hold(2, 'hand', true), hold(3, 'finish')] }));
    const t = text(html({ problemId: 'p1' }));
    expect(t).toContain('1 hold was taken off the wall and has been left out.');
    expect(t).toContain('Hand 0');
  });
  it('has the Number the holds switch, off for a new problem and with no numbers drawn', () => {
    const h = html();
    expect(h).toMatch(/<button[^>]*role="switch"[^>]*aria-checked="false"[^>]*data-number-holds[^>]*>Number the holds/);
    expect(h).not.toContain('data-number="');
  });
  it('a numbered problem opens with the switch on and its numbers on the photo', () => {
    problemQ = ready(problem({ holds: [{ ...hold(1, 'start'), n: 1 }, { ...hold(2, 'hand'), n: 2 }, { ...hold(3, 'finish'), n: 3 }] }));
    const h = html({ problemId: 'p1' });
    expect(h).toMatch(/aria-checked="true"[^>]*data-number-holds/);
    expect(h.match(/data-number="/g)).toHaveLength(3);
  });
  it('a problem whose holds cannot change keeps its numbers and has no switch', () => {
    problemQ = ready(problem({ canEditHolds: false, holds: [{ ...hold(1, 'start'), n: 1 }, hold(3, 'finish')] }));
    const h = html({ problemId: 'p1' });
    expect(h).toContain('data-number="1"');
    expect(h).not.toContain('data-number-holds');
  });
  it('a problem on an older photo keeps its holds and says they cannot change', () => {
    problemQ = ready(problem({ canEditHolds: false, photo: { id: 'old', width: 2048, height: 1536, version: 1, current: false, replacedAt: null } }));
    const h = html({ problemId: 'p1' });
    const t = text(h);
    expect(t).toContain("This wall has a newer photo now. Holds on this problem can't be changed.");
    expect(h).toContain('data-role="start"');
    expect(h).not.toContain('data-hold-picker');
    expect(h).toContain('data-photo-viewer="view"');
  });
  it('asks before leaving with unsaved work', () => {
    const h = html({ wallId: 'w1', useGuard: () => ({ blocked: true, proceed: noop, stay: noop }) });
    const t = text(h);
    expect(t).toContain("Leave without saving? This problem isn't saved yet.");
    expect(t).toContain('Leave');
    expect(t).toContain('Stay');
  });
  it('map-first: leaving answers through the app’s one confirm, Leave in red and Stay beside it (D16)', () => {
    flags.mapFirst = true;
    try {
      const h = html({ wallId: 'w1', useGuard: () => ({ blocked: true, proceed: noop, stay: noop }) });
      const ask = h.match(/<div role="alert" data-ask="leave".*?<\/div><\/div><\/div>/)?.[0] ?? '';
      expect(ask).toContain('data-glass-confirm');
      expect(ask).toMatch(/data-control="confirm-yes"[^>]*aria-label="Leave"[^>]*style="color:var\(--ink-vermilion-text\)"[^>]*>Leave</);
      expect(ask).toMatch(/data-control="confirm-no"[^>]*aria-label="Stay"[^>]*>Stay</);
    } finally {
      flags.mapFirst = false;
    }
  });
  it('the leave prompt is pinned to the top of the screen', () => {
    const h = html({ wallId: 'w1', useGuard: () => ({ blocked: true, proceed: noop, stay: noop }) });
    const box = h.match(/<div[^>]*data-leave-prompt[^>]*>/)?.[0] ?? '';
    expect(box).toContain('sticky');
    expect(box).toContain('top-0');
    expect(box).toContain('z-20');
    expect(h.indexOf('data-leave-prompt')).toBeLessThan(h.indexOf('data-step'));
  });
  it('an edit whose only start hold was taken off the wall opens with Next enabled and says what was left out', () => {
    problemQ = ready(problem({ holds: [hold(1, 'start', true), hold(2, 'hand'), hold(3, 'finish')] }));
    const h = html({ problemId: 'p1' });
    expect(h).not.toMatch(/<button[^>]*data-next[^>]*\sdisabled=""/);
    const t = text(h);
    expect(t).toContain('Start 0');
    expect(t).toContain('1 hold was taken off the wall and has been left out.');
    expect(t).not.toContain('Pick a start hold.');
  });
  it('a new problem still needs its roles', () => {
    expect(html()).toMatch(/<button[^>]*data-next[^>]*\sdisabled=""/);
  });
  it('every button has 44 px and an inset focus ring', () => {
    const buttons = html().match(/<button[^>]*>/g) ?? [];
    expect(buttons.length).toBeGreaterThan(8);
    for (const b of buttons) {
      if (b.includes('role="radio"')) continue; // Segmented is shared and already built to 44 px
      expect(b, b).toContain('min-h-11');
      expect(b, b).toContain('focus-visible:outline-offset-[-2px]');
    }
  });
  it('has no game words and no due wording', () => {
    expect(text(html())).not.toMatch(/\b(xp|level|division|territory|ink|crown|scout|bounty|league|due|overdue)\b/i);
  });
});

describe('DetailsStep', () => {
  const view = (over: Partial<Parameters<typeof DetailsStep>[0]> = {}) =>
    renderToStaticMarkup(<DetailsStep form={initForm(null)} dispatch={noop} angleDeg={30} issue={null} {...over} />);
  it('has every field, the angle as text and the step name', () => {
    const h = view();
    const t = text(h);
    expect(t).toContain('Step 2 of 3: Details');
    expect(t).toContain('Name');
    expect(t).toContain('Random');
    expect(t).toContain('Grade');
    expect(t).toContain('Foot rule');
    expect(t).toContain('Style');
    expect(t).toContain('Description');
    expect(t).toContain('30° wall');
    expect(h).toContain('maxLength="40"');
  });
  it('the Name label wraps only the input; Random is its own button', () => {
    const h = view();
    const label = h.match(/<label[^>]*>(?:(?!<\/label>).)*<input[^>]*maxLength="40"[^>]*>(?:(?!<\/label>).)*<\/label>/)?.[0] ?? '';
    expect(label).toContain('Name');
    expect(label).not.toContain('Random');
    expect(h).toMatch(/<button[^>]*aria-label="Random name"[^>]*>Random</);
  });
  it('the grade select runs V? then V0 to V17', () => {
    const h = view();
    const grade = h.match(/<select[^>]*data-grade[^>]*>.*?<\/select>/)?.[0] ?? '';
    expect(grade.match(/<option/g)).toHaveLength(19);
    expect(grade).toContain('>V?<');
    expect(grade).toContain('>V0<');
    expect(grade).toContain('>V17<');
  });
  it('the foot rule is a radio group of the four presets and your own words, with text only for your own', () => {
    const h = view();
    expect(h.match(/type="radio"/g)).toHaveLength(5);
    for (const w of ['Marked feet only', 'Any feet', 'Feet follow hands', 'No feet', 'Your own words']) expect(text(h)).toContain(w);
    expect(h).not.toContain('data-foot-text');
    expect(view({ form: { ...initForm(null), footKey: 'custom' } })).toContain('data-foot-text');
  });
  it('lists the gym presets after the four built-ins and before Your own words', () => {
    const presets = [{ id: 'a', label: 'Red feet' }, { id: 'b', label: 'No heel hooks' }];
    const h = view({ presets });
    expect(h.match(/type="radio"/g)).toHaveLength(7);
    const t = text(h);
    const at = (w: string) => t.indexOf(w);
    expect(at('No feet')).toBeLessThan(at('Red feet'));
    expect(at('Red feet')).toBeLessThan(at('No heel hooks'));
    expect(at('No heel hooks')).toBeLessThan(at('Your own words'));
    expect(view()).not.toContain('Red feet');
  });
  it('checks the preset a custom rule matches, and shows no text box for it', () => {
    const presets = [{ id: 'a', label: 'Red feet' }];
    const h = view({ presets, form: { ...initForm(null), footKey: 'custom', footText: 'Red feet' } });
    expect(h.match(/type="radio"[^>]*checked=""/g)).toHaveLength(1);
    expect(h).toMatch(/<label[^>]*>\s*<input[^>]*checked=""[^>]*>\s*Red feet/);
    expect(h).not.toContain('data-foot-text');
    const own = view({ presets, form: { ...initForm(null), footKey: 'custom', footText: 'My words' } });
    expect(own).toContain('data-foot-text');
    expect(own).toMatch(/<label[^>]*>\s*<input[^>]*checked=""[^>]*>\s*Your own words/);
  });
  it('has 18 style chips; with 3 chosen the rest are disabled and the limit is said', () => {
    const none = view();
    expect(none.match(/data-style="/g)).toHaveLength(18);
    expect(none).not.toContain('3 styles at most.');
    const three = view({ form: { ...initForm(null), tags: ['holds-crimp', 'holds-jug', 'movement-dyno'] } });
    expect(text(three)).toContain('3 styles at most.');
    expect(three.match(/data-style="[^"]*"[^>]*aria-pressed="true"/g)).toHaveLength(3);
    const off = three.match(/<button[^>]*data-style="[^"]*"[^>]*>/g)!.filter((b) => b.includes('aria-pressed="false"'));
    expect(off).toHaveLength(15);
    for (const b of off) expect(b).toContain('disabled=""');
  });
  it('the description counts from 450 characters', () => {
    expect(view()).not.toContain('data-desc-count');
    const h = view({ form: { ...initForm(null), description: 'x'.repeat(450) } });
    expect(h).toContain('data-desc-count');
    expect(text(h)).toContain('450 / 500');
    expect(view()).toContain('maxLength="500"');
  });
  it('shows the first thing to fix, and Next is disabled until there is none', () => {
    const bad = view({ issue: 'name_empty' });
    expect(text(bad)).toContain('Give it a name.');
    expect(bad).toMatch(/<button[^>]*data-next[^>]*\sdisabled=""/);
    expect(view()).not.toMatch(/<button[^>]*data-next[^>]*\sdisabled=""/);
    expect(view()).toContain('>Back<');
  });
  it('every button has 44 px and an inset focus ring', () => {
    for (const b of view().match(/<button[^>]*>/g) ?? []) {
      expect(b, b).toContain('min-h-11');
      expect(b, b).toContain('focus-visible:outline-offset-[-2px]');
    }
  });
});

describe('CheckStep', () => {
  const summary = { name: 'Quiet Otter', grade: 3, rule: 'Marked feet only', roles: 'Start: 2 holds · Hands: 4 holds · Feet: 2 holds · Finish: 1 hold', tags: ['Crimp'], angleDeg: 30 };
  const view = (kind: 'new' | 'draft' | 'published', busy = false, sentIt = false) =>
    renderToStaticMarkup(<CheckStep kind={kind} busy={busy} summary={summary} sentIt={sentIt} onSentIt={noop} onDraft={noop} onPublish={noop} onChanges={noop} onBack={noop}><i data-photo /></CheckStep>);
  it('shows the photo, the summary and the step name', () => {
    const h = view('new');
    const t = text(h);
    expect(h).toContain('data-photo');
    expect(t).toContain('Step 3 of 3: Check');
    expect(t).toContain('Quiet Otter');
    expect(t).toContain('V3');
    expect(t).toContain('Marked feet only');
    expect(t).toContain('Start: 2 holds · Hands: 4 holds · Feet: 2 holds · Finish: 1 hold');
    expect(t).toContain('Crimp');
  });
  it('a new or draft problem can be saved as a draft or published', () => {
    for (const k of ['new', 'draft'] as const) {
      const t = text(view(k));
      expect(t).toContain('Save as draft');
      expect(t).toContain('Publish');
      expect(t).not.toContain('Save changes');
    }
  });
  it('a new or draft problem has the I sent it switch, off unless set; a published one does not', () => {
    for (const k of ['new', 'draft'] as const) {
      const h = view(k);
      expect(h).toMatch(/role="switch"[^>]*aria-checked="false"[^>]*>\s*I sent it/);
      expect(h).toContain('min-h-11');
      expect(view(k, false, true)).toMatch(/role="switch"[^>]*aria-checked="true"/);
    }
    expect(text(view('published'))).not.toContain('I sent it');
  });
  it('a published problem only has Save changes', () => {
    const t = text(view('published'));
    expect(t).toContain('Save changes');
    expect(t).not.toContain('Save as draft');
    expect(t).not.toContain('Publish');
  });
  it('disables the actions while saving', () => {
    const buttons = view('new', true).match(/<button[^>]*data-save[^>]*>/g) ?? [];
    expect(buttons.length).toBe(2);
    for (const b of buttons) expect(b).toContain('disabled=""');
  });
});

describe('ProblemSaveError', () => {
  const err = (code: string, extra: Record<string, unknown> = {}) => Object.assign(new ApiError(409, code), extra);
  const view = (e: unknown) => renderToStaticMarkup(<ProblemSaveError error={e} onLoad={noop} onKeep={noop} />);
  it('a change on another phone offers both ways out', () => {
    const h = view(err('problem_changed', { version: 5 }));
    const t = text(h);
    expect(h).toContain('role="alert"');
    expect(t).toContain('This problem was changed on another phone after you opened it.');
    expect(t).toContain('Load the saved version');
    expect(t).toContain('Save mine over it');
  });
  it('signed out says to sign in and that the work is kept', () => {
    const t = text(view(err('unauthorized', { status: 401 })));
    expect(t).toContain('Sign in to set a problem.');
    expect(t).toContain('kept on this phone');
  });
  it('a removed problem has its own line, never a connection line', () => {
    expect(text(view(err('not_found', { status: 404 })))).toContain('This problem was removed.');
  });
  it('anything else is one line', () => {
    const h = view(err('not_current'));
    expect(text(h)).toContain("This wall has a newer photo now. Holds on this problem can't be changed.");
    expect(h).not.toContain('<button');
    expect(text(view(new TypeError('x')))).toContain("Couldn't save. Check your connection and try again.");
  });
});

describe('hold edits after others sent the problem', () => {
  it('say so in plain words instead of the newer-photo line', () => {
    problemQ = ready(problem({ status: 'published', publishedAt: 1, canEditHolds: false, canDelete: false }));
    const h = html({ problemId: 'p1' });
    const t = text(h);
    expect(t).toContain("Others have sent this problem, so its holds can't be changed. You can still change the name, grade and description.");
    expect(t).not.toContain('newer photo');
    expect(h).not.toContain('data-hold-picker');
  });
});

describe('an old draft (S6)', () => {
  const summary = { name: 'Quiet Otter', grade: 3, rule: 'Marked feet only', roles: 'Start: 2 holds', tags: [], angleDeg: 30 };
  const view = (canPublish: boolean) =>
    renderToStaticMarkup(<CheckStep kind="draft" busy={false} summary={summary} sentIt={false} onSentIt={noop} onDraft={noop} onPublish={noop} onChanges={noop} onBack={noop} canPublish={canPublish}><i /></CheckStep>);
  it('keeps Save as draft and drops Publish and the I sent it switch when it cannot be published', () => {
    const t = text(view(false));
    expect(t).toContain('Save as draft');
    expect(t).not.toMatch(/\bPublish\b/);
    expect(view(false)).not.toContain('data-sent-it');
  });
  it('shows Publish when it can', () => {
    expect(text(view(true))).toMatch(/\bPublish\b/);
  });
});

describe('the header Back', () => {
  it('steps back one step, and leaves only from the first', () => {
    expect(stepBefore('check')).toBe('details');
    expect(stepBefore('details')).toBe('holds');
    expect(stepBefore('holds')).toBeNull();
  });

  // The header Back's `first` handler. (No live DOM renderer in this repo and a static render runs no effects, so this
  // tests the handler itself rather than a click through ProblemSetterView.)
  it('on step 2 the header Back goes to step 1, and does nothing while a save is under way', () => {
    const goStep = vi.fn();
    expect(stepBackFirst('details', false, goStep)).toBe(true);
    expect(goStep).toHaveBeenCalledWith('holds');
    goStep.mockClear();
    expect(stepBackFirst('check', true, goStep)).toBe(true);
    expect(goStep).not.toHaveBeenCalled();
    expect(stepBackFirst('holds', false, goStep)).toBe(false);
    expect(goStep).not.toHaveBeenCalled();
  });
});
