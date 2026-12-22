// Map-first (switch on): the editors that were left on old pills are glass. A new list's fields are the kit's and a
// circuit's color is a check list (no pills); putting a list in order uses the kit's card and glass pills; foot rules
// and the wall's photo pickers are glass pills; Retire asks with the red glass confirm.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SPRAY_CIRCUIT_COLORS, type SprayWallPage } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const noop = () => {};
vi.mock('../map/mapFirst', async (orig) => ({ ...(await orig<typeof import('../map/mapFirst')>()), mapFirstOn: () => true }));
vi.mock('./useSprayLists', () => ({
  useSprayList: () => ({}),
  useSaved: () => ({}),
  useWallLists: () => ({}),
  useListActions: () => ({ patch: noop, remove: noop, setIn: noop, order: noop, create: noop, gymOrder: noop }),
  refreshLists: noop,
}));
vi.mock('./useBrowse', () => ({
  useFootRules: () => ({ isPending: false, isError: false, data: { canEdit: true, presets: [{ id: 'a', label: 'Red feet' }] }, refetch: noop }),
  useFootRuleActions: () => ({ add: noop, remove: noop }),
}));

const { NewListForm } = await import('./WallLists');
const { ListOrderEditor } = await import('./ListOrderEditor');
const { FootPresets } = await import('./FootPresets');
const { PanelBody } = await import('./StaffPhotoPanel');

const OLD_PILL = /class="vekt-press inline-flex min-h-11/;
const photo = (id: string) => ({ id, width: 2048, height: 1536, version: null });
const page = (over: Partial<SprayWallPage> = {}): SprayWallPage => ({
  gym: { slug: 'sst', name: 'Momentum Silver Street' },
  wall: { id: 'w1', name: '40° wall', angleDeg: 40, symmetric: false, status: 'draft', photo: null },
  canEdit: true,
  draftPhoto: null,
  angleLocked: false,
  pastCount: 0,
  reset: null,
  ...over,
});
const body = (over: Partial<Parameters<typeof PanelBody>[0]> = {}) =>
  renderToStaticMarkup(
    <PanelBody page={page()} stage="idle" error="" confirmRetire={false} confirmReset={false} onConfirmReset={noop} onCancelReset={noop} draftUrl={{ url: 'blob:x', failed: false, retry: noop }} onPick={noop} onPublish={noop} onAskRetire={noop} onCancelRetire={noop} onRetire={noop} onEdit={noop} {...over} />,
  );

describe('staff and own-list editors in glass', () => {
  it('a new circuit: the kit’s field, the colour a check list read out as radios, Make list a filled glass pill', () => {
    const h = renderToStaticMarkup(<NewListForm kind="circuit" wallId="w1" onDone={noop} onCancel={noop} />);
    expect(h).toMatch(/<input[^>]*class="h-12 w-full rounded-\[14px\]/);
    expect(h).toContain('<div role="radiogroup" aria-label="Color">');
    expect(h.match(/role="radio"/g)?.length).toBe(SPRAY_CIRCUIT_COLORS.length);
    expect(h).toContain(`data-row="colour-${SPRAY_CIRCUIT_COLORS[0]}"`);
    expect(h).toMatch(/<button type="submit" disabled="" class="vekt-glass[^"]*vekt-glass-fill">Make list<\/button>/);
    expect(h).not.toMatch(OLD_PILL);
    expect(h).not.toContain('border-hair-strong');
  });

  it('putting a list in order: the rows in the kit’s card, Move up and down glass pills, Save order filled', () => {
    const h = renderToStaticMarkup(<ListOrderEditor items={[{ id: 'a', name: 'Quiet Otter' }, { id: 'b', name: 'Red Fox' }]} onSave={async () => {}} onCancel={noop} />);
    expect(h).toMatch(/<ol class="mx-4 overflow-hidden rounded-\[14px\]/);
    expect(h).toMatch(/aria-label="Move Quiet Otter down" class="vekt-glass/);
    expect(h).toMatch(/disabled="" class="vekt-glass[^"]*vekt-glass-fill">Save order<\/button>/);
    expect(h).not.toMatch(OLD_PILL);
    expect(h).not.toContain('border-hair');
  });

  it('foot rules: the heading in 800, Remove and Add glass pills, the kit’s field', () => {
    const h = renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><FootPresets wallId="w1" /></QueryClientProvider>);
    expect(h).toContain('class="text-[17px] font-[800]"');
    expect(h).toMatch(/aria-label="Remove Red feet"[^>]*class="vekt-glass/);
    expect(h).toMatch(/<input[^>]*class="h-12 w-full rounded-\[14px\]/);
    expect(h).toMatch(/<button type="submit" disabled="" class="vekt-glass[^"]*">Add<\/button>/);
    expect(h).not.toMatch(OLD_PILL);
  });

  it('the staff panel: photo pickers and Publish glass pills, Retire the red glass confirm', () => {
    const d = body({ page: page({ draftPhoto: photo('d1') }) });
    expect(d).toMatch(/<label class="vekt-glass[^"]*">Take a photo/);
    expect(d).toMatch(/data-publish-photo="[^"]*" class="vekt-glass[^"]*vekt-glass-fill self-start"/);
    expect(d).not.toMatch(OLD_PILL);
    const r = body({ confirmRetire: true });
    expect(r).toContain('data-glass-confirm');
    expect(r).toMatch(/data-control="confirm-yes"[^>]*style="color:var\(--ink-vermilion-text\)"/);
    expect(r).not.toContain('border-red');
  });
});
