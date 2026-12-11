import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { SprayHold, SprayHoldSet, SprayWallPage } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../session';

const noop = () => {};
type WallQ = { isPending: boolean; isError: boolean; data: SprayWallPage | null | undefined; error: unknown; refetch: () => void };
type HoldsQ = { isPending: boolean; isError: boolean; data: SprayHoldSet | null | undefined; error: unknown; refetch: () => Promise<{ data: SprayHoldSet | null | undefined }> };
let wallQ: WallQ;
let holdsQ: HoldsQ;
let me: { isPending: boolean; isError: boolean; data: { id: string; profileComplete: boolean } | undefined };
let photoUrl: { url: string | null; failed: boolean; retry: () => void };
let backup: { baseVersion: number; holds: SprayHold[] } | null;
vi.mock('./useSpray', () => ({ useSprayWall: () => wallQ }));
vi.mock('./useHolds', () => ({ useHolds: () => holdsQ, useSaveHolds: () => ({ save: noop }) }));
vi.mock('./usePhotoUrl', () => ({ usePhotoUrl: () => photoUrl }));
vi.mock('./holdsBackup', () => ({ readBackup: () => backup, writeBackup: () => {}, clearBackup: () => {} }));
vi.mock('../session', async (orig) => ({ ...(await orig<typeof import('../session')>()), useMe: () => me }));
vi.mock('@tanstack/react-router', () => ({ useRouter: () => ({ navigate: noop, history: { back: noop } }), useParams: () => ({ wallId: 'w1' }), useBlocker: () => {} }));

const { HoldEditorView, SaveProblem, EditBar } = await import('./HoldEditor');

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sq = (n: number): SprayHoldSet['holds'][number] => ({ id: id(n), points: [[0.1, 0.1], [0.2, 0.1], [0.2, 0.2], [0.1, 0.2]] });
const page = (over: Partial<SprayWallPage> = {}): SprayWallPage => ({
  gym: { slug: 'sst', name: 'Momentum Silver Street' },
  wall: { id: 'w1', name: '40° wall', angleDeg: 40, symmetric: false, status: 'published', photo: { id: 'p1', width: 2048, height: 1536, version: 2 } },
  canEdit: true,
  draftPhoto: null,
  angleLocked: true,
  pastCount: 0,
  reset: null,
  ...over,
});
const holdSet = (holds: SprayHoldSet["holds"] = [sq(1), sq(2)], over: Partial<SprayHoldSet> = {}): SprayHoldSet => ({ photoId: 'p1', width: 2048, height: 1536, version: 3, editable: true, holds, ...over });
const ready = <T,>(data: T) => ({ isPending: false, isError: false, data, error: null, refetch: noop });
const html = () =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <HoldEditorView wallId="w1" go={noop} back={<i />} />
    </QueryClientProvider>,
  );
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ');

beforeEach(() => {
  me = { isPending: false, isError: false, data: { id: 'u1', profileComplete: true } };
  wallQ = ready(page());
  holdsQ = { ...ready(holdSet()), refetch: async () => ({ data: holdSet() }) };
  photoUrl = { url: 'blob:abc', failed: false, retry: noop };
  backup = null;
  vi.stubGlobal('navigator', { onLine: true });
});

describe('HoldEditorView states', () => {
  it('signed out, offline, loading, error, missing', () => {
    me = { isPending: false, isError: false, data: undefined };
    expect(text(html())).toContain('Sign in to see this spray wall.');
    me = { isPending: false, isError: false, data: { id: 'u', profileComplete: true } };
    wallQ = { ...ready(undefined), isError: true, error: new ApiError(401, 'unauthorized') };
    expect(text(html())).toContain('Sign in to see this spray wall.');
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
  it('shows the Mark holds title and the back control', () => {
    const h = html();
    expect(text(h)).toContain('Mark holds');
    expect(h).toContain('<i></i>');
  });
  it('non-staff see that only staff can mark holds', () => {
    wallQ = ready(page({ canEdit: false }));
    const h = html();
    expect(text(h)).toContain("Only this gym's staff can mark holds.");
    expect(h).not.toContain('role="application"');
  });
  it('a wall with no published photo says to publish one', () => {
    wallQ = ready(page({ wall: { ...page().wall, photo: null } }));
    expect(text(html())).toContain('Publish a photo before marking holds.');
  });
  it('a wall refetch that fails keeps the editor up with an offline banner', () => {
    wallQ = { ...ready(page()), isError: true, error: new TypeError('Failed to fetch') };
    const h = html();
    expect(h).toContain('role="application"');
    expect(text(h)).toContain("You're offline. Your changes are kept on this phone.");
    wallQ = ready(page());
    expect(html()).not.toContain('data-offline-banner');
    vi.stubGlobal('navigator', { onLine: false });
    expect(html()).toContain('role="application"');
    expect(html()).toContain('data-offline-banner');
  });
  it('holds loading, failed, missing and not editable', () => {
    holdsQ = { ...ready(undefined), isPending: true, refetch: async () => ({ data: undefined }) };
    expect(text(html())).toContain('Loading the holds');
    holdsQ = { ...ready(undefined), isError: true, error: new ApiError(500, 'failed'), refetch: async () => ({ data: undefined }) };
    expect(text(html())).toContain("Couldn't load the holds.");
    holdsQ = { ...ready(null), refetch: async () => ({ data: null }) };
    expect(html()).toContain('data-spray-missing');
    holdsQ = { ...ready(holdSet([], { editable: false })), refetch: async () => ({ data: undefined }) };
    expect(text(html())).toContain('This wall has a newer photo now.');
  });
});

describe('HoldEditorView editor', () => {
  it('shows the top line, the mode control with View chosen, and the viewer with touch-none', () => {
    const h = html();
    const t = text(h);
    expect(t).toContain('40° wall · 40° · Photo 2');
    const modes = h.match(/<div[^>]*role="radiogroup"[^>]*>/)?.[0] ?? '';
    expect(modes).toContain('aria-label="Mode"');
    expect(h).toMatch(/role="radio"[^>]*aria-checked="true"[^>]*>\s*<span[^>]*>View</);
    expect(t).toContain('Edit');
    const viewer = h.match(/<div[^>]*role="application"[^>]*>/)?.[0] ?? '';
    expect(viewer).toContain('touch-none');
    expect(viewer).not.toContain('touch-pan-y');
    expect(viewer).toContain('data-photo-viewer="view"');
    expect(h).toContain('data-hold="' + id(1) + '"');
    expect(text(h)).toContain('Pinch or use the zoom buttons to zoom. Drag to move around.');
  });
  it('the bottom bar has Undo, Redo, the count and Saved when clean', () => {
    const h = html();
    const t = text(h);
    expect(t).toContain('Undo');
    expect(t).toContain('Redo');
    expect(t).toContain('2 holds');
    expect(t).toContain('Saved');
    expect(h).toMatch(/<button[^>]*data-save="true"[^>]*\sdisabled=""/);
    expect(h).toMatch(/<button[^>]*data-undo="true"[^>]*\sdisabled=""/);
    expect(h).not.toContain('data-hold-actions');
  });
  it('one hold reads 1 hold', () => {
    holdsQ = { ...ready(holdSet([sq(1)])), refetch: async () => ({ data: undefined }) };
    expect(text(html())).toContain('1 hold');
    expect(text(html())).not.toContain('1 holds');
  });
  it('a hold-less photo shows 0 holds and no outlines', () => {
    holdsQ = { ...ready(holdSet([])), refetch: async () => ({ data: undefined }) };
    const h = html();
    expect(text(h)).toContain('0 holds');
    expect(h).not.toContain('data-hold=');
  });
  it('the photo loading and failed states keep the bar', () => {
    photoUrl = { url: null, failed: false, retry: noop };
    expect(text(html())).toContain('Loading the photo');
    photoUrl = { url: null, failed: true, retry: noop };
    const t = text(html());
    expect(t).toContain("Couldn't load the photo.");
    expect(t).toContain('Try again');
    expect(t).toContain('Undo');
  });
  it('asks to restore a backup that differs from the saved holds, with both buttons', () => {
    backup = { baseVersion: 3, holds: [sq(1), sq(2), sq(3)] };
    const h = html();
    const t = text(h);
    expect(t).toContain('You have unsaved holds on this phone from earlier. Restore them?');
    expect(t).toContain('Restore');
    expect(t).toContain('Discard');
    expect(h).toContain('data-ask="restore"');
  });
  it('does not ask when the backup is the saved set', () => {
    backup = { baseVersion: 3, holds: holdSet().holds };
    expect(html()).not.toContain('data-ask');
  });
  it('has a live region and no game words', () => {
    const h = html();
    expect(h).toMatch(/<p[^>]*role="status"[^>]*aria-live="polite"[^>]*class="sr-only"/);
    expect(text(h)).not.toMatch(/\b(xp|level|division|territory|ink|crown|scout|bounty|league|due|overdue)\b/i);
  });
  it('every button has 44 px and an inset focus ring', () => {
    backup = { baseVersion: 3, holds: [sq(1), sq(2), sq(3)] };
    const buttons = html().match(/<button[^>]*>/g) ?? [];
    expect(buttons.length).toBeGreaterThan(8);
    for (const b of buttons) {
      if (b.includes('role="radio"')) continue; // Segmented is shared and already built to 44 px
      expect(b, b).toContain('min-h-11');
      expect(b, b).toContain('focus-visible:outline-offset-[-2px]');
    }
  });
});

describe('EditBar', () => {
  const props = { editing: undefined as boolean | undefined, count: 12, unsavedCount: 3, canUndo: true, canRedo: false, saveLabel: 'Save' as 'Save' | 'Saving' | 'Saved', selected: false, hasPoint: false, onUndo: noop, onRedo: noop, onSave: noop, onSmaller: noop, onBigger: noop, onRemovePoint: noop, onDelete: noop, onDone: noop };
  const bar = (over: Partial<typeof props> = {}) => renderToStaticMarkup(<EditBar {...props} {...over} />);
  it('Save is enabled with changes and shows the unsaved count', () => {
    const h = bar();
    expect(h).not.toMatch(/<button[^>]*data-save="true"[^>]*\sdisabled=""/);
    expect(text(h)).toContain('12 holds');
    expect(text(h)).toContain('3 unsaved changes');
    expect(h).toMatch(/<button[^>]*data-redo="true"[^>]*\sdisabled=""/);
  });
  it('in Edit the second row is always there at one fixed height, so selecting a hold moves nothing', () => {
    const rowOf = (h: string) => h.match(/<div[^>]*data-hold-actions[^>]*>/)?.[0] ?? '';
    const idle = bar({ editing: true, selected: false });
    const picked = bar({ editing: true, selected: true, hasPoint: true });
    expect(rowOf(idle)).toContain('h-11');
    expect(rowOf(idle)).toBe(rowOf(picked));
    expect(text(idle)).toContain('Tap the photo to add a hold.');
    expect(text(idle)).not.toContain('Done');
    expect(bar()).not.toContain('data-hold-actions');
    // Every hold button keeps its size so Done stays on the one row.
    for (const b of picked.match(/<button[^>]*>(?:Smaller|Bigger|Remove point|Delete|Done)</g) ?? []) expect(b).toContain('shrink-0');
  });
  it('Done is outside the scrolling area, so it is always on screen', () => {
    const h = bar({ editing: true, selected: true, hasPoint: true });
    const scroll = h.match(/<div[^>]*data-hold-scroll[^>]*>.*?<\/div>/)?.[0] ?? '';
    expect(scroll).toContain('overflow-x-auto');
    expect(scroll).toContain('Remove point');
    expect(scroll).not.toContain('Done');
    expect(h).toMatch(/<button[^>]*data-done[^>]*>Done</);
  });
  it('Saving and Saved disable Save', () => {
    for (const saveLabel of ['Saving', 'Saved'] as const) {
      const h = bar({ saveLabel, unsavedCount: 0 });
      expect(h).toMatch(/<button[^>]*data-save="true"[^>]*\sdisabled=""/);
      expect(text(h)).toContain(saveLabel);
      expect(text(h)).not.toContain('unsaved');
    }
  });
  it('a selected hold adds Smaller, Bigger, Delete hold and Done; Remove point only with a point', () => {
    const t = text(bar({ selected: true }));
    for (const word of ['Smaller', 'Bigger', 'Delete', 'Done']) expect(t).toContain(word);
    expect(bar({ selected: true })).toContain('aria-label="Delete hold"');
    expect(t).not.toContain('Remove point');
    expect(text(bar({ selected: true, hasPoint: true }))).toContain('Remove point');
    expect(text(bar())).not.toContain('Smaller');
  });
});

describe('SaveProblem', () => {
  const err = (status: number, code: string, extra: Record<string, unknown> = {}) => Object.assign(new ApiError(status, code), extra);
  const view = (e: unknown) => renderToStaticMarkup(<SaveProblem error={e} onLoadTheirs={noop} onSaveMine={noop} />);
  it('holds_changed shows both buttons', () => {
    const h = view(err(409, 'holds_changed', { version: 5 }));
    expect(h).toContain('role="alert"');
    const t = text(h);
    expect(t).toContain('Someone else saved holds on this photo after you opened it.');
    expect(t).toContain('Load their holds');
    expect(t).toContain('Save mine over theirs');
    expect(h).toContain('data-load-theirs');
    expect(h).toContain('data-save-mine');
  });
  it('other errors show only their line', () => {
    const h = view(err(400, 'invalid', { index: 4, reason: 'crosses' }));
    expect(text(h)).toContain('Hold 5 crosses over itself. Move its points apart and save again.');
    expect(h).not.toContain('<button');
    expect(text(view(new TypeError('x')))).toContain('Your changes are still on this phone.');
  });
});
