import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_BROWSE, type BrowseState } from './browseFilter';

vi.mock('../safety/PersonMenu', () => ({ Sheet: ({ title, children }: { title: string; children: React.ReactNode }) => <section role="dialog" aria-label={title}>{children}</section> }));
const { BrowseFilterSheet } = await import('./BrowseFilterSheet');

const noop = () => {};
const presets = [{ id: 'g1', label: 'Red feet' }];
const html = (state: BrowseState = DEFAULT_BROWSE, count: number | null = 23, p = presets) =>
  renderToStaticMarkup(<BrowseFilterSheet state={state} presets={p} onApply={noop} onClose={noop} count={count} />);
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');

describe('BrowseFilterSheet', () => {
  it('is the Filter problems sheet', () => {
    expect(html()).toContain('aria-label="Filter problems"');
  });
  it('has From and To selects, Any then V0 to V17, and an Include V? switch', () => {
    const h = html();
    for (const l of ['From', 'To']) {
      const sel = h.match(new RegExp(`<select[^>]*aria-label="${l}"[^>]*>.*?</select>`))?.[0] ?? '';
      expect(sel.match(/<option/g)).toHaveLength(19);
      expect(sel).toContain('>Any<');
      expect(sel).toContain('>V0<');
      expect(sel).toContain('>V17<');
      expect(sel).toContain('min-h-11');
    }
    expect(h).toMatch(/<button[^>]*role="switch"[^>]*aria-checked="true"[^>]*>\s*Include V\?/);
  });
  it('shows the chosen range and V? out', () => {
    const h = html({ ...DEFAULT_BROWSE, gmin: 3, gmax: 5, vq: false });
    expect(h).toMatch(/<option value="3" selected="">V3</);
    expect(h).toMatch(/<option value="5" selected="">V5</);
    expect(h).toMatch(/role="switch"[^>]*aria-checked="false"/);
  });
  it('lists the foot rule chips: Any rule, the four presets, then the gym own, as one choice', () => {
    const h = html({ ...DEFAULT_BROWSE, foot: 'p:g1' });
    const group = h.match(/<div[^>]*role="radiogroup"[^>]*aria-label="Foot rule"[^>]*>.*?<\/div>/)?.[0] ?? '';
    const labels = [...group.matchAll(/role="radio"[^>]*>([^<]*)</g)].map((m) => m[1]);
    expect(labels).toEqual(['Any rule', 'Marked feet only', 'Any feet', 'Feet follow hands', 'No feet', 'Red feet']);
    expect(group.match(/aria-checked="true"/g)).toHaveLength(1);
    expect(group).toMatch(/aria-checked="true"[^>]*>Red feet</);
    expect(html()).toMatch(/aria-checked="true"[^>]*>Any rule</);
  });
  it('has 18 style chips; the 4th is disabled once 3 are on, and the limit is said', () => {
    const none = html();
    expect(none.match(/data-style="/g)).toHaveLength(18);
    expect(text(none)).not.toContain('3 styles at most.');
    const three = html({ ...DEFAULT_BROWSE, tags: ['holds-crimp', 'holds-jug', 'movement-dyno'] });
    expect(text(three)).toContain('3 styles at most.');
    const off = three.match(/<button[^>]*data-style="[^"]*"[^>]*>/g)!.filter((b) => b.includes('aria-pressed="false"'));
    expect(off).toHaveLength(15);
    for (const b of off) expect(b).toContain('disabled=""');
  });
  it('words the apply button from the count', () => {
    const apply = (n: number | null) => text(html(DEFAULT_BROWSE, n).match(/<button[^>]*data-apply[^>]*>.*?<\/button>/)?.[0] ?? '').trim();
    expect(apply(23)).toBe('Show 23 problems');
    expect(apply(1)).toBe('Show 1 problem');
    expect(apply(null)).toBe('Show problems');
    expect(apply(0)).toBe('No problems match');
    expect(html(DEFAULT_BROWSE, 0).match(/<button[^>]*data-apply[^>]*>/)?.[0]).toContain('disabled=""');
    expect(html(DEFAULT_BROWSE, 5).match(/<button[^>]*data-apply[^>]*>/)?.[0]).not.toContain('disabled=""');
  });
  it('gives every chip its own key (Any rule and Any feet differ)', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    html();
    expect(err.mock.calls.map((c) => String(c[0])).filter((m) => m.includes('same key'))).toEqual([]);
    err.mockRestore();
  });
  it('has Clear filters', () => {
    expect(text(html())).toContain('Clear filters');
  });
  it('every button has 44 px and an inset focus ring', () => {
    for (const b of html().match(/<button[^>]*>/g) ?? []) {
      expect(b).toContain('min-h-11');
      expect(b).toContain('focus-visible:outline-offset-[-2px]');
    }
  });
  it('has Your climbing (Any, Not sent, Sent) and Liked only', () => {
    const h = html();
    expect(text(h)).toContain('Your climbing');
    const group = h.match(/<div[^>]*role="radiogroup"[^>]*aria-label="Your climbing"[^>]*>.*?<\/div>/)?.[0] ?? '';
    expect([...group.matchAll(/role="radio"[^>]*>([^<]*)</g)].map((m) => m[1])).toEqual(['Any', 'Not sent', 'Sent']);
    expect(group).toMatch(/aria-checked="true"[^>]*>Any</);
    expect(h).toMatch(/role="switch"[^>]*aria-checked="false"[^>]*>\s*Liked only/);
    expect(html({ ...DEFAULT_BROWSE, sent: 'unsent', liked: true })).toMatch(/aria-checked="true"[^>]*>Not sent</);
    expect(html({ ...DEFAULT_BROWSE, liked: true })).toMatch(/role="switch"[^>]*aria-checked="true"[^>]*>\s*Liked only/);
  });
});

describe('the hold filter row (S6)', () => {
  const H = '11111111-1111-4111-8111-111111111111';
  const withPhoto = (state: BrowseState = DEFAULT_BROWSE) =>
    renderToStaticMarkup(<BrowseFilterSheet state={state} presets={[]} onApply={noop} onClose={noop} count={5} photo={{ id: 'p1', width: 2048, height: 1536 }} url="blob:x" />);
  it('has Problems using a hold and a Pick a hold button when the sheet knows the photo', () => {
    const h = withPhoto();
    expect(text(h)).toContain('Problems using a hold');
    expect(h).toMatch(/<button[^>]*data-pick-hold-row[^>]*>Pick a hold<\/button>/);
    expect(text(h)).not.toContain('Uses the hold you picked');
  });
  it('shows the chip and Clear once a hold is picked', () => {
    const h = withPhoto({ ...DEFAULT_BROWSE, hold: H });
    expect(text(h)).toContain('Uses the hold you picked');
    expect(h).toMatch(/<button[^>]*>Clear<\/button>/);
    expect(text(h)).toContain('Pick a hold');
  });
  it('has no row without a photo (as before)', () => {
    expect(text(html())).not.toContain('Problems using a hold');
  });
  it('the new buttons have 44 px and an inset focus ring', () => {
    for (const el of withPhoto({ ...DEFAULT_BROWSE, hold: H }).match(/<button[^>]*data-(?:pick-hold-row|clear-hold)[^>]*>/g) ?? []) {
      expect(el, el).toContain('min-h-11');
      expect(el, el).toContain('focus-visible:outline-offset-[-2px]');
    }
  });
});

describe('benchmarks, saved and list rows (S7)', () => {
  const L1 = '00000000-0000-4000-8000-000000000001';
  const L2 = '00000000-0000-4000-8000-000000000002';
  const lists = { gym: [{ id: L1, name: 'Warm-ups' }], mine: [{ id: L2, name: 'Projects' }] };
  const withLists = (state: BrowseState = DEFAULT_BROWSE, l: typeof lists = lists) =>
    renderToStaticMarkup(<BrowseFilterSheet state={state} presets={[]} onApply={noop} onClose={noop} count={5} lists={l} />);
  it('has Benchmarks only and Saved only as switches', () => {
    const h = withLists();
    expect(h).toMatch(/role="switch"[^>]*aria-checked="false"[^>]*>\s*Benchmarks only/);
    expect(h).toMatch(/role="switch"[^>]*aria-checked="false"[^>]*>\s*Saved only/);
    const on = withLists({ ...DEFAULT_BROWSE, bench: true, saved: true });
    expect(on).toMatch(/aria-checked="true"[^>]*>\s*Benchmarks only/);
    expect(on).toMatch(/aria-checked="true"[^>]*>\s*Saved only/);
  });
  it('has an In a list select: Any list, the gym lists, then yours', () => {
    const sel = withLists().match(/<select[^>]*aria-label="In a list"[^>]*>.*?<\/select>/)?.[0] ?? '';
    expect(sel).toContain('min-h-11');
    expect([...sel.matchAll(/<option[^>]*>([^<]*)</g)].map((m) => m[1])).toEqual(['Any list', 'Warm-ups', 'Projects']);
    expect(withLists({ ...DEFAULT_BROWSE, inList: L2 }).match(/<select[^>]*aria-label="In a list"[^>]*>.*?<\/select>/)?.[0]).toMatch(new RegExp(`<option value="${L2}" selected="">Projects`));
  });
  it('has no In a list row when the wall has no lists, and none when the sheet is not given any', () => {
    expect(withLists(DEFAULT_BROWSE, { gym: [], mine: [] })).not.toContain('In a list');
    expect(html()).not.toContain('In a list');
    expect(text(html())).toContain('Benchmarks only');
  });
});

describe('BrowseFilterSheet sort and my climbs', () => {
  it('has Sort as one choice, the current one checked', () => {
    const h = html({ ...DEFAULT_BROWSE, sort: 'hard' });
    const group = h.match(/<div[^>]*role="radiogroup"[^>]*aria-label="Sort"[^>]*>.*?<\/div>/)?.[0] ?? '';
    expect([...group.matchAll(/role="radio"[^>]*>([^<]*)</g)].map((m) => m[1])).toEqual(['Newest', 'Easiest first', 'Hardest first', 'Recent activity']);
    expect(group).toMatch(/aria-checked="true"[^>]*>Hardest first</);
  });
  it('has My climbs only just where asked (a past version), and no Sort while it is on', () => {
    expect(text(html())).not.toContain('My climbs only');
    const h = renderToStaticMarkup(<BrowseFilterSheet state={{ ...DEFAULT_BROWSE, view: 'mine' }} presets={presets} onApply={noop} onClose={noop} count={1} mineRow />);
    expect(h).toMatch(/aria-checked="true"[^>]*>\s*My climbs only/);
    expect(h).not.toContain('aria-label="Sort"');
  });
});
