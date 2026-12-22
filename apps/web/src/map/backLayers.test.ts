import { createMemoryHistory } from '@tanstack/react-router';
import { describe, expect, it } from 'vitest';
import { baseKey, keptPages, layersMoved, startLayers, syncLayers } from './backLayers';

const idx = (h: ReturnType<typeof createMemoryHistory>) => (h.location.state as { __TSR_index: number }).__TSR_index;

/** A sheet at /you over the map: the map's entry, then the sheet's. */
function sheet() {
  const h = createMemoryHistory({ initialEntries: ['/'] });
  h.push('/you');
  return h;
}

describe('back layers', () => {
  it('each pushed page gets an entry; Back goes one page back, then to the sheet, then to the map', () => {
    const h = sheet();
    const stack = startLayers(h, '/you');
    expect(stack).toEqual([]);
    syncLayers(h, stack, 2, '/you', ['sessions', 'session:1']);
    expect(idx(h)).toBe(3);
    expect(h.location.pathname).toBe('/you');
    expect(keptPages(h.location.state, '/you')).toEqual(['sessions', 'session:1']);
    h.back();
    expect(layersMoved(stack, idx(h), '/you', h.location.pathname)).toBe(1);
    expect(keptPages(h.location.state, '/you')).toEqual(['sessions']);
    h.back();
    expect(layersMoved(stack, idx(h), '/you', h.location.pathname)).toBe(1);
    expect(stack).toEqual([]);
    h.back();
    expect(h.location.pathname).toBe('/');
  });

  it('a link that opens a sheet on a page (/lists/l1) gives that page no entry: one Back closes it to the map', () => {
    const h = createMemoryHistory({ initialEntries: ['/'] });
    h.push('/lists/l1');
    const stack = startLayers(h, '/lists/l1');
    syncLayers(h, stack, 0, '/lists/l1', ['l1'], 1);
    expect(idx(h)).toBe(1);
    h.back();
    expect(h.location.pathname).toBe('/');
  });

  it('a page pushed over the page a link opened gets one entry, which keeps both pages; drawn again there, one Back a page', () => {
    const h = createMemoryHistory({ initialEntries: ['/'] });
    h.push('/lists/l1');
    const stack = startLayers(h, '/lists/l1');
    syncLayers(h, stack, 1, '/lists/l1', ['l1', 'report'], 1);
    expect(idx(h)).toBe(2);
    expect(keptPages(h.location.state, '/lists/l1')).toEqual(['l1', 'report']);
    // A climb opened off the report, then Back: the sheet comes back on both pages.
    h.push('/climb/c1');
    h.back();
    const again = startLayers(h, '/lists/l1');
    expect(again).toEqual([2]);
    expect(keptPages(h.location.state, '/lists/l1')).toEqual(['l1', 'report']);
    syncLayers(h, again, 1, '/lists/l1', ['l1', 'report'], 1);
    expect(idx(h)).toBe(2);
    h.back();
    expect(layersMoved(again, idx(h), '/lists/l1', h.location.pathname)).toBe(1);
    expect(h.location.pathname).toBe('/lists/l1');
    h.back();
    expect(h.location.pathname).toBe('/');
  });

  it('after the sheet goes back off the page a link opened, a page pushed gets its own entry', () => {
    const h = createMemoryHistory({ initialEntries: ['/'] });
    h.push('/settings/delete');
    const stack = startLayers(h, '/settings/delete');
    syncLayers(h, stack, 0, '/settings/delete', ['delete'], 1);
    // The sheet's Back to the root (no pages, nothing opened by the address now), then a push.
    syncLayers(h, stack, 0, '/settings/delete', [], 0);
    syncLayers(h, stack, 1, '/settings/delete', ['account'], 0);
    expect(idx(h)).toBe(2);
    h.back();
    expect(layersMoved(stack, idx(h), '/settings/delete', h.location.pathname)).toBe(1);
    h.back();
    expect(h.location.pathname).toBe('/');
  });

  it('the in-sheet Back takes its own entry off', () => {
    const h = sheet();
    const stack = startLayers(h, '/you');
    syncLayers(h, stack, 2, '/you', ['a', 'b']);
    syncLayers(h, stack, 1, '/you', ['a']);
    expect(idx(h)).toBe(2);
    expect(layersMoved(stack, idx(h), '/you', h.location.pathname)).toBe(0);
    syncLayers(h, stack, 0, '/you', []);
    expect(idx(h)).toBe(1);
  });

  it('closing the sheet with pages pushed leaves its pages alone and pushes nothing on the map', () => {
    const h = sheet();
    const stack = startLayers(h, '/you');
    syncLayers(h, stack, 2, '/you', ['a', 'b']);
    h.go(-3); // SheetHost.close(): straight to the map's entry
    expect(h.location.pathname).toBe('/');
    expect(layersMoved(stack, idx(h), '/you', h.location.pathname)).toBe(0);
    syncLayers(h, stack, 2, '/you', ['a', 'b']);
    expect(idx(h)).toBe(0);
  });

  it('a sheet opened again on one of its layer entries gets its pages back, and Back still goes one page', () => {
    const h = sheet();
    const first = startLayers(h, '/you');
    syncLayers(h, first, 2, '/you', ['sessions', 'session:1']);
    // A climb tapped on the session page takes the top entry's place (openClimb replaces over a sheet).
    h.replace('/climb/c1');
    expect(keptPages(h.location.state, '/climb/c1')).toBeNull();
    h.back();
    expect(keptPages(h.location.state, '/you')).toEqual(['sessions']);
    const again = startLayers(h, '/you');
    expect(again).toEqual([2]);
    h.back();
    expect(layersMoved(again, idx(h), '/you', h.location.pathname)).toBe(1);
    h.back();
    expect(h.location.pathname).toBe('/');
  });

  it('pages kept for one sheet are not read by another, nor on an entry they were copied into', () => {
    const h = sheet();
    const stack = startLayers(h, '/you');
    syncLayers(h, stack, 1, '/you', ['a']);
    expect(keptPages(h.location.state, '/settings')).toBeNull();
    h.push('/you', { ...(h.location.state as object) } as never);
    expect(keptPages(h.location.state, '/you')).toBeNull();
    expect(startLayers(h, '/you')).toEqual([]);
  });

  it('a sheet that opens with fewer pages than its entry kept trims the extra entries', () => {
    const h = sheet();
    syncLayers(h, startLayers(h, '/you'), 2, '/you', ['a', 'b']);
    const again = startLayers(h, '/you');
    syncLayers(h, again, 0, '/you', []);
    expect(idx(h)).toBe(1);
  });

  it('the entry under the layers keeps its key, so a #rate there is not seen again on every page', () => {
    const h = createMemoryHistory({ initialEntries: ['/'] });
    h.push('/climb/c1#rate');
    const key = baseKey(h.location.state);
    expect(key).toBe((h.location.state as { __TSR_key: string }).__TSR_key);
    syncLayers(h, startLayers(h, '/climb/c1'), 2, '/climb/c1', ['take', 'comments']);
    expect(h.location.hash).toBe('#rate');
    expect(baseKey(h.location.state)).toBe(key);
    h.back();
    expect(baseKey(h.location.state)).toBe(key);
  });

  it('without pages (the map, the zone card) it keeps no pages and ignores the address', () => {
    const h = createMemoryHistory({ initialEntries: ['/'] });
    const stack = startLayers(h, null);
    syncLayers(h, stack, 1, null);
    expect(idx(h)).toBe(1);
    expect((h.location.state as { vektLayer?: number }).vektLayer).toBe(1);
    h.back();
    expect(layersMoved(stack, idx(h), null, '/elsewhere')).toBe(1);
  });

  it('a climb reached through a person page goes back to it with Back, so no entry is left that Back cannot close', () => {
    const h = createMemoryHistory({ initialEntries: ['/'] });
    h.push('/climb/a');
    syncLayers(h, startLayers(h, '/climb/a'), 2, '/climb/a', ['senders', 'person']);
    h.replace('/climb/b'); // the climb tapped on the person page takes that page's entry
    h.back(); // its Back
    const a = startLayers(h, '/climb/a');
    expect(a).toEqual([2]);
    syncLayers(h, a, 2, '/climb/a', ['senders', 'person']); // the sheet opens on both pages again
    expect(idx(h)).toBe(3);
    for (const left of [1, 0]) {
      h.back();
      expect(layersMoved(a, idx(h), '/climb/a', h.location.pathname)).toBe(1);
      expect(a.length).toBe(left);
    }
    h.back();
    expect(h.location.pathname).toBe('/');
  });
});
