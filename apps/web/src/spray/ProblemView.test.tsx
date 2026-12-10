import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Pt, SprayProblem, SprayRole } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../session';

const noop = () => {};
type Q = { isPending: boolean; isError: boolean; data: SprayProblem | null | undefined; error: unknown; refetch: () => void };
let q: Q;
let me: { isPending: boolean; isError: boolean; data: { id: string; profileComplete: boolean } | undefined };
let photoUrl: { url: string | null; failed: boolean; retry: () => void };
vi.mock('./useProblems', () => ({ useProblem: () => q, useProblemActions: () => ({ remove: noop, hide: noop }) }));
vi.mock('./usePhotoUrl', () => ({ usePhotoUrl: () => photoUrl }));
vi.mock('../session', async (orig) => ({ ...(await orig<typeof import('../session')>()), useMe: () => me }));

const { ProblemViewView } = await import('./ProblemView');

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sq = (n: number): Pt[] => [[0.05 + n * 0.08, 0.2], [0.1 + n * 0.08, 0.2], [0.1 + n * 0.08, 0.25], [0.05 + n * 0.08, 0.25]];
const hold = (n: number, role: SprayRole, removed = false) => ({ id: id(n), role, points: sq(n), removed });
const problem = (over: Partial<SprayProblem> = {}): SprayProblem => ({
  id: 'p1', version: 1, name: 'Quiet Otter', grade: 3, footRule: { key: 'marked', text: null }, description: 'Stay left of the seam.', tags: ['holds-crimp'], status: 'published',
  createdAt: 1, updatedAt: 1, publishedAt: 1,
  wall: { id: 'w1', name: '30° wall', angleDeg: 30 }, gym: { slug: 'sst', name: 'Momentum Silver Street' }, photo: { id: 'ph1', width: 2048, height: 1536, version: 1, current: true },
  setter: { userId: 'u9', name: 'Sam' }, own: false, canEdit: false, canEditHolds: false, canHide: false, hidden: false,
  holds: [hold(1, 'start'), hold(2, 'start'), hold(3, 'hand'), hold(4, 'hand'), hold(5, 'foot'), hold(6, 'finish')],
  ...over,
});
const ready = (data: SprayProblem | null | undefined): Q => ({ isPending: false, isError: false, data, error: null, refetch: noop });
const html = () =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <ProblemViewView problemId="p1" go={noop} back={<i />} />
    </QueryClientProvider>,
  );
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ');

beforeEach(() => {
  me = { isPending: false, isError: false, data: { id: 'u1', profileComplete: true } };
  q = ready(problem());
  photoUrl = { url: 'blob:abc', failed: false, retry: noop };
  vi.stubGlobal('navigator', { onLine: true });
});

describe('ProblemViewView states', () => {
  it('signed out, offline, loading, error, missing', () => {
    me = { isPending: false, isError: false, data: undefined };
    expect(text(html())).toContain('Sign in to see this problem.');
    me = { isPending: false, isError: false, data: { id: 'u', profileComplete: true } };
    q = { ...ready(undefined), isError: true, error: new ApiError(401, 'unauthorized') };
    expect(text(html())).toContain('Sign in to see this problem.');
    q = { ...ready(undefined), isError: true, error: new TypeError('Failed to fetch') };
    expect(text(html())).toContain("You're offline.");
    q = { ...ready(undefined), isPending: true };
    expect(html()).toContain('aria-busy');
    q = { ...ready(undefined), isError: true, error: new ApiError(500, 'failed') };
    expect(text(html())).toContain("Couldn't load this problem.");
    q = ready(null);
    const h = html();
    expect(h).toContain('data-problem-missing');
    expect(text(h)).toContain("This problem isn't available.");
  });
});

describe('ProblemViewView loaded', () => {
  it('shows the name as the title and the top line', () => {
    const t = text(html());
    expect(t).toContain('Quiet Otter');
    expect(t).toContain('V3 · Marked feet only · 30° wall 30°');
  });
  it('draws every mark, the legend and the text list', () => {
    const h = html();
    for (const r of ['start', 'hand', 'foot', 'finish']) expect(h).toContain(`data-role="${r}"`);
    expect(h.match(/data-hold="/g)).toHaveLength(6);
    expect(h).toContain('data-legend');
    const t = text(h);
    expect(t).toContain('Start: 2 holds · Hands: 2 holds · Feet: 1 hold · Finish: 1 hold');
    const viewer = h.match(/<div[^>]*role="application"[^>]*>/)?.[0] ?? '';
    expect(viewer).toContain('data-photo-viewer="view"');
    expect(viewer).toContain('touch-pan-y');
  });
  it('has the Dim the wall switch, on by default', () => {
    const h = html();
    expect(h).toMatch(/<button[^>]*role="switch"[^>]*aria-checked="true"[^>]*>[^<]*Dim the wall/);
    expect(h).toContain('data-dim');
  });
  it('lists removed holds, tags, the description and who set it', () => {
    q = ready(problem({ holds: [hold(1, 'start'), hold(2, 'hand', true), hold(3, 'finish')] }));
    const t = text(html());
    expect(t).toContain('1 hold on this problem was taken off the wall.');
    expect(t).toContain('Crimp');
    expect(t).toContain('Stay left of the seam.');
    expect(t).toContain('Set by Sam');
  });
  it('an anonymous setter reads A climber', () => {
    q = ready(problem({ setter: null }));
    expect(text(html())).toContain('Set by A climber');
  });
  it('a custom foot rule and V? read as written', () => {
    q = ready(problem({ grade: null, footRule: { key: 'custom', text: 'No heel hooks' } }));
    expect(text(html())).toContain('V? · No heel hooks · 30° wall 30°');
  });
  it('others get Report, and nothing else', () => {
    const h = html();
    const t = text(h);
    expect(t).toContain('Report');
    for (const w of ['Edit', 'Delete', 'Hide']) expect(t).not.toMatch(new RegExp(`\\b${w}\\b`));
  });
  it('the setter gets Edit and Delete and no Report; a draft says Draft', () => {
    q = ready(problem({ own: true, canEdit: true, status: 'draft', publishedAt: null }));
    const h = html();
    const t = text(h);
    expect(h).toContain('href="/spray/problem/p1/edit"');
    expect(t).toContain('Edit');
    expect(t).toContain('Delete');
    expect(t).toContain('Draft');
    expect(t).not.toContain('Report');
    expect(t).not.toContain('Hide');
  });
  it('a setter whose problem staff hid can delete but not edit it', () => {
    q = ready(problem({ own: true, canEdit: true, hidden: true }));
    const h = html();
    expect(h).not.toContain('/edit"');
    expect(text(h)).toContain('Delete');
    expect(text(h)).toContain('The gym hid this problem.');
  });
  it('staff get Hide, and Show again with the gym line when hidden', () => {
    q = ready(problem({ canHide: true }));
    expect(text(html())).toContain('Hide');
    q = ready(problem({ canHide: true, hidden: true }));
    const t = text(html());
    expect(t).toContain('Show again');
    expect(t).toContain('The gym hid this problem.');
    q = ready(problem({ own: true, canEdit: true, hidden: true }));
    expect(text(html())).toContain('The gym hid this problem.');
  });
  it('every button has 44 px and an inset focus ring', () => {
    q = ready(problem({ own: true, canEdit: true, canHide: true }));
    const buttons = html().match(/<(?:button|a)[^>]*>/g) ?? [];
    expect(buttons.length).toBeGreaterThan(6);
    for (const b of buttons.filter((x) => /^<(?:button|a) /.test(x) && !x.includes('href="/"'))) {
      expect(b, b).toContain('min-h-11');
      expect(b, b).toContain('focus-visible:outline-offset-[-2px]');
    }
  });
  it('the photo loading and failed states keep the page', () => {
    photoUrl = { url: null, failed: false, retry: noop };
    expect(text(html())).toContain('Loading the photo');
    photoUrl = { url: null, failed: true, retry: noop };
    const t = text(html());
    expect(t).toContain("Couldn't load the photo.");
    expect(t).toContain('Start: 2 holds');
  });
  it('has no game words, no due wording and no ink or grade for the setter', () => {
    q = ready(problem({ own: true, canEdit: true, canHide: true }));
    expect(text(html())).not.toMatch(/\b(xp|level|division|territory|ink|crown|scout|bounty|league|due|overdue)\b/i);
  });
});
