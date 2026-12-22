// The map-first look of the spray screens (switch on): the glass layer over the shell, glass controls with their old data
// attributes, the problem list as kit rows. The same screens with the switch off are the other spray tests.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { SprayProblemCard, SprayWallPage } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { card, PHOTO } from './browseFixtures';
import { forgetVisits } from './browseSession';

const noop = () => {};
let glassOn = true;
vi.mock('../map/mapFirst', async (orig) => ({ ...(await orig<typeof import('../map/mapFirst')>()), mapFirstOn: () => glassOn }));
vi.mock('@tanstack/react-router', () => ({ useRouter: () => ({ navigate: noop, history: { back: noop, canGoBack: () => true } }), useParams: () => ({ wallId: 'w1' }) }));

// The wall page's data.
type WQ = { isPending: boolean; isError: boolean; data: SprayWallPage | null | undefined; error: unknown; refetch: () => void };
let wq: WQ;
let me: { isPending: boolean; isError: boolean; data: { id: string; profileComplete: boolean } | undefined };
vi.mock('./useSpray', () => ({ useSprayWall: () => wq, useSprayActions: () => ({}) }));
vi.mock('./usePhotoUrl', () => ({ usePhotoUrl: () => ({ url: 'blob:abc', failed: false, retry: noop }) }));
vi.mock('./FootPresets', () => ({ FootPresets: ({ wallId }: { wallId: string }) => <div data-foot-presets={wallId} /> }));
vi.mock('../session', async (orig) => ({ ...(await orig<typeof import('../session')>()), useMe: () => me }));

// The problem list's data.
type B = { isPending: boolean; isError: boolean; error: unknown; data: { pages: { items: SprayProblemCard[]; nextCursor: string | null; total: number | null }[] } | undefined; hasNextPage: boolean; isFetchingNextPage: boolean; isFetchNextPageError: boolean; isPlaceholderData: boolean; fetchStatus: 'idle'; fetchNextPage: () => Promise<unknown>; refetch: () => void };
let b: B;
vi.mock('./useBrowse', () => ({ useBrowse: () => b, useBrowseCount: () => null, useFootRules: () => ({ data: { canEdit: false, presets: [] } }), useFootRuleActions: () => ({}) }));
vi.mock('./useHolds', () => ({ useHolds: () => ({ data: { holds: [] } }) }));
vi.mock('./useSprayLists', () => ({ useWallLists: () => ({ data: { gym: [], mine: [] } }) }));

const { SprayFrame, SprayPill, GlassBack, GLASS_TAP, CHOICE_GLASS, onGlassTap, sprayTextButton } = await import('./glass');
const { haptics } = await import('../design/haptics');
const { GlassConfirm } = await import('../design/confirm');
const { SprayBack } = await import('./SprayBack');
const { MoreButton } = await import('./OverflowMenu');
const { ProblemBrowser } = await import('./ProblemBrowser');
const { SprayWallView } = await import('./SprayWallScreen');

const wrap = (node: React.ReactNode) => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>);
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
const wallPage = (over: Partial<SprayWallPage> = {}): SprayWallPage => ({
  gym: { slug: 'sst', name: 'Momentum Silver Street' },
  wall: { id: 'w1', name: '40° wall', angleDeg: 40, symmetric: false, status: 'published', photo: { id: 'p1', width: 2048, height: 1536, version: 1 } },
  canEdit: false,
  draftPhoto: null,
  angleLocked: true,
  pastCount: 2,
  reset: null,
  ...over,
});
const browsed = (items: SprayProblemCard[], nextCursor: string | null = null): B => ({ isPending: false, isError: false, error: null, data: { pages: [{ items, nextCursor, total: items.length }] }, hasNextPage: nextCursor !== null, isFetchingNextPage: false, isFetchNextPageError: false, isPlaceholderData: false, fetchStatus: 'idle', fetchNextPage: async () => ({}), refetch: noop });

beforeEach(() => {
  glassOn = true;
  forgetVisits();
  me = { isPending: false, isError: false, data: { id: 'u1', profileComplete: true } };
  wq = { isPending: false, isError: false, data: wallPage(), error: null, refetch: noop };
  b = browsed([card(), card({ id: 'a2', name: 'Open Heron', sent: true })], 'more');
  vi.stubGlobal('navigator', { onLine: true });
});

describe('the glass layer', () => {
  it('a spray page is a dark layer over the shell and its tab bar, with a glass back', () => {
    const h = wrap(<SprayFrame name="past" title="Past versions" back={<GlassBack onBack={noop} />}>body</SprayFrame>);
    expect(h).toContain('data-spray-glass="past"');
    expect(h).toMatch(/class="fixed inset-0 z-\[35\]/);
    expect(h).toContain('data-glass-back');
    expect(h).toContain('vekt-glass');
    expect(text(h)).toContain('Past versions');
  });
  it('a page with no back keeps the old frame (no way out otherwise), and so does every page with the switch off', () => {
    expect(wrap(<SprayFrame title="Gym">body</SprayFrame>)).not.toContain('data-spray-glass');
    glassOn = false;
    expect(wrap(<SprayFrame title="Past versions" back={<i />}>body</SprayFrame>)).not.toContain('data-spray-glass');
  });
  it('back and ⋯ are glass and keep their labels and data attributes', () => {
    const back = wrap(<SprayBack go={noop} fallback="/" />);
    expect(back).toContain('aria-label="Back"');
    expect(back).toContain('data-glass-back');
    const more = wrap(<MoreButton onClick={noop} />);
    expect(more).toContain('data-more');
    expect(more).toContain('aria-haspopup="dialog"');
    expect(more).toContain('vekt-glass');
    glassOn = false;
    expect(wrap(<SprayBack go={noop} fallback="/" />)).not.toContain('vekt-glass');
  });
  it('a pill carries its data attributes and disabled into glass, and is the old pill with the switch off', () => {
    const on = wrap(<SprayPill plain="old-pill" data-next="" disabled onClick={noop}>Next</SprayPill>);
    expect(on).toContain('data-next');
    expect(on).toContain('disabled');
    expect(on).toContain('vekt-glass');
    expect(on).not.toContain('old-pill');
    glassOn = false;
    const off = wrap(<SprayPill plain="old-pill" data-next="" onClick={noop}>Next</SprayPill>);
    expect(off).toContain('class="old-pill"');
    expect(off).not.toContain('vekt-glass');
  });
});

describe('the problem list in glass', () => {
  const list = () => wrap(<ProblemBrowser wall={{ id: 'w1' }} photo={{ id: 'p1', ...PHOTO }} url="blob:abc" go={noop} />);
  it('is the climb sheet’s rows: the grade chip, name, setter and date, and Sent for a send', () => {
    const h = list();
    expect(h).toContain('data-problem-list');
    expect(h).toContain('data-row="problem-a2"');
    // The sent mark is inside the card, as on the old row.
    expect(h).toMatch(/data-problem-card="a2">(?:(?!data-problem-card=).)*data-sent=""/s);
    expect(text(h)).toContain('Open Heron');
    expect(h).toMatch(/data-row="problem-a2"[^>]*>.*?>V4<\/span>.*?Open Heron.*?<span data-sent="">Sent<\/span>/s);
    expect(h).not.toContain('<ul');
  });
  it('Filter is a glass control with its old hook, beside a glass search', () => {
    const h = list();
    expect(h).toMatch(/<button[^>]*data-open-filters=""[^>]*>/);
    expect(h).toMatch(/aria-label="Filter"[^>]*aria-haspopup="dialog"|aria-haspopup="dialog"[^>]*aria-label="Filter"/);
    expect(h).toContain('type="search"');
    expect(h).toContain('Show more');
  });
  it('with the switch off it is the old list', () => {
    glassOn = false;
    const h = list();
    expect(h).toContain('<ul');
    expect(h).not.toContain('data-row="problem-a2"');
  });
});

describe('a spray wall in glass', () => {
  const html = () => wrap(<SprayWallView wallId="w1" go={noop} back={<GlassBack onBack={noop} />} />);
  it('is the photo full screen with back, Filter, create and ⋯ over it, and the climbs in a glass sheet', () => {
    const h = html();
    expect(h).toContain('data-spray-glass="wall"');
    expect(h).toContain('data-wall-backdrop');
    expect(h).toContain('data-photo-viewer="view"');
    expect(h).toMatch(/<button[^>]*aria-label="Create new climb"[^>]*data-set-problem=""|<button[^>]*data-set-problem=""[^>]*aria-label="Create new climb"/);
    expect(h).toContain('data-more');
    expect(h).toContain('data-sheet="spray-wall"');
    expect(h).toContain('data-detent="half"');
    expect(h).toContain('data-spray-wall-page="w1"');
    expect(h).toContain('data-problem-list');
    expect(text(h)).toContain('40° · Momentum Silver Street');
    // No old header: the title is the sheet's.
    expect(h).not.toContain('<header');
  });
  it("a draft wall with no photo stays a page (staff tools), on the glass layer with the old content", () => {
    wq = { ...wq, data: wallPage({ canEdit: true, wall: { id: 'w1', name: '40° wall', angleDeg: 40, symmetric: false, status: 'draft', photo: null } }) };
    const h = html();
    expect(h).toContain('data-spray-glass="wall"');
    expect(h).not.toContain('data-sheet="spray-wall"');
    expect(h).toContain('data-manage-wall');
  });
  it('signed out it is a page with a glass sign-in', () => {
    me = { isPending: false, isError: false, data: undefined };
    const h = html();
    expect(text(h)).toContain('Sign in to see this spray wall.');
    expect(h).toMatch(/<a[^>]*class="vekt-glass[^"]*"[^>]*>Sign in</);
  });
  it('with the switch off it is the old page', () => {
    glassOn = false;
    const h = html();
    expect(h).not.toContain('data-spray-glass');
    expect(h).not.toContain('data-sheet="spray-wall"');
    expect(h).toContain('data-set-problem');
  });
});

describe('glass taps', () => {
  // A stand-in for the element under the finger: `closest` finds the control it sits in.
  const press = (control: { disabled?: boolean } | null, button = 0) => ({ button, target: { closest: (sel: string) => (sel === '.vekt-glass-tap' ? control : null) } }) as unknown as PointerEvent;
  it('a finger on a GLASS_TAP control gives the same light impact as GlassButton', () => {
    const feel = vi.spyOn(haptics, 'impactLight').mockImplementation(() => {});
    onGlassTap(press({}));
    expect(feel).toHaveBeenCalledTimes(1);
    // Not for a disabled one, a press outside one, or a right click.
    onGlassTap(press({ disabled: true }));
    onGlassTap(press(null));
    onGlassTap(press({}, 2));
    expect(feel).toHaveBeenCalledTimes(1);
    feel.mockRestore();
  });
  it('GLASS_TAP carries the mark the listener looks for; sprayTextButton is it with the switch on and the old button off', () => {
    expect(GLASS_TAP).toContain('vekt-glass-tap');
    // The vote grades and a hold's role capsules feel the same.
    expect(CHOICE_GLASS).toContain('vekt-glass-tap');
    expect(sprayTextButton('old underline')).toBe(GLASS_TAP);
    glassOn = false;
    expect(sprayTextButton('old underline')).toBe('old underline');
  });
});

describe('a glass confirm', () => {
  it('is two glass capsules, the destructive one first and red', () => {
    const h = wrap(<GlassConfirm yes="Delete" no="Cancel" yesLabel="Delete comment" onYes={noop} onNo={noop} />);
    expect(h).toMatch(/data-glass-confirm/);
    expect(h).toMatch(/<button[^>]*data-control="confirm-yes"[^>]*aria-label="Delete comment"[^>]*style="color:var\(--ink-vermilion-text\)"[^>]*>Delete<\/button>/);
    expect(h).toMatch(/<button[^>]*data-control="confirm-no"[^>]*aria-label="Cancel"[^>]*>Cancel<\/button>/);
    expect(h).not.toContain('opacity-40');
  });
  it('dims both while the answer is saving', () => {
    const h = wrap(<GlassConfirm yes="Undo" no="Keep" busy onYes={noop} onNo={noop} />);
    expect(h.match(/opacity-40/g)).toHaveLength(2);
  });
});
