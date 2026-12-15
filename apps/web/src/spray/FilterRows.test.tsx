// The filter sheet in the map-first look: rows with a summary that open a check list, glass switches, no wall of pills.
// The old sheet (switch off) is BrowseFilterSheet.test.tsx.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_BROWSE, type BrowseState } from './browseFilter';

vi.mock('../map/mapFirst', async (orig) => ({ ...(await orig<typeof import('../map/mapFirst')>()), mapFirstOn: () => true }));
vi.mock('./SpraySheet', () => ({ SpraySheet: ({ title, children }: { title: string; children: React.ReactNode }) => <section role="dialog" aria-label={title}>{children}</section> }));
const { FilterRows, gradeSummary } = await import('./FilterRows');
const { Pick, Radio } = await import('./glassRows');
const { BrowseFilterSheet } = await import('./BrowseFilterSheet');

const noop = () => {};
const presets = [{ id: 'g1', label: 'Red feet' }];
const rows = (draft: BrowseState = DEFAULT_BROWSE, over: Partial<Parameters<typeof FilterRows>[0]> = {}) =>
  renderToStaticMarkup(<FilterRows draft={draft} change={noop} presets={presets} canPickHold={false} onPickHold={noop} mineRow={false} count={3} onApply={noop} {...over} />);
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
/** A summary row: its title, then what is picked. */
const row = (h: string, data: string) => h.match(new RegExp(`<button[^>]*data-row="${data}"[^>]*>.*?</button>`))?.[0] ?? '';

describe('the grade summary', () => {
  it('says the range in words', () => {
    expect(gradeSummary(DEFAULT_BROWSE)).toBe('Any');
    expect(gradeSummary({ gmin: 2, gmax: 6, vq: true })).toBe('V2 to V6');
    expect(gradeSummary({ gmin: 4, gmax: 4, vq: true })).toBe('V4');
    expect(gradeSummary({ gmin: 2, gmax: null, vq: true })).toBe('V2 and up');
    expect(gradeSummary({ gmin: null, gmax: 6, vq: true })).toBe('Up to V6');
    expect(gradeSummary({ gmin: 2, gmax: 6, vq: false })).toBe('V2 to V6, no V?');
  });
});

describe('filter rows', () => {
  it('are rows with what is picked, closed until tapped, and no pills', () => {
    const h = rows();
    expect(text(row(h, 'sort'))).toBe(' Sort Newest ');
    expect(text(row(h, 'grade'))).toBe(' Grade Any ');
    expect(text(row(h, 'foot'))).toBe(' Foot rule Any rule ');
    expect(text(row(h, 'style'))).toBe(' Style Any ');
    expect(text(row(h, 'sent'))).toBe(' Your climbing Any ');
    expect(h.match(/aria-expanded="false"/g)).toHaveLength(5);
    expect(h).not.toContain('aria-expanded="true"');
    // No option shows until its row opens, so there is no wall of chips.
    expect(h).not.toContain('data-style=');
    expect(h).not.toContain('role="radio"');
  });
  it('summarise what is picked', () => {
    const h = rows({ ...DEFAULT_BROWSE, sort: 'hard', gmin: 3, gmax: 5, foot: 'p:g1', tags: ['holds-crimp', 'holds-sloper'], sent: 'unsent' });
    expect(text(row(h, 'sort'))).toContain('Hardest first');
    expect(text(row(h, 'grade'))).toContain('V3 to V5');
    expect(text(row(h, 'foot'))).toContain('Red feet');
    expect(text(row(h, 'style'))).toContain('Crimp, Sloper');
    expect(text(row(h, 'sent'))).toContain('Not sent');
  });
  it('have the on/off choices as the glass switch, and the foot buttons', () => {
    const h = rows({ ...DEFAULT_BROWSE, liked: true });
    expect(h).toMatch(/data-row="liked".*?role="switch" aria-checked="true"/);
    expect(h).toMatch(/data-row="bench".*?role="switch" aria-checked="false"/);
    expect(h).toMatch(/data-row="saved".*?role="switch" aria-checked="false"/);
    expect(h).not.toContain('data-row="mine"');
    expect(h).toMatch(/<button[^>]*data-apply=""[^>]*>Show 3 problems<\/button>/);
    expect(text(h)).toContain('Clear filters');
  });
  it('can not apply a filter that leaves nothing', () => {
    expect(rows(DEFAULT_BROWSE, { count: 0 })).toMatch(/<button[^>]*data-apply=""[^>]*disabled=""[^>]*>No problems match</);
  });
  it('has My climbs only where asked, the hold row with a photo, and In a list with lists', () => {
    const h = rows({ ...DEFAULT_BROWSE, hold: 'h1' }, { mineRow: true, canPickHold: true, lists: { gym: [{ id: 'l1', name: 'Board day' }], mine: [] } });
    expect(h).toMatch(/data-row="mine".*?role="switch"/);
    expect(h).toMatch(/<button[^>]*data-row="pick-hold"[^>]*data-pick-hold-row=""[^>]*data-hold-chip=""/);
    expect(h).toContain('data-clear-hold');
    expect(h).toMatch(/<select aria-label="In a list"[^>]*>.*?>Board day</);
  });
  it('an open row is a check list: one pick is checked, read as a radio', () => {
    const h = renderToStaticMarkup(
      <Pick title="Sort" summary="Newest" open onToggle={noop} data="sort">
        <Radio title="Newest" on onTap={noop} data="sort-new" />
        <Radio title="Hardest first" on={false} onTap={noop} data="sort-hard" />
      </Pick>,
    );
    expect(h).toContain('aria-expanded="true"');
    expect(h).toMatch(/data-row="sort-new" role="radio" aria-checked="true"/);
    expect(h).toMatch(/data-row="sort-hard" role="radio" aria-checked="false"/);
    expect(h).not.toContain('aria-pressed');
  });
});

describe('the filter sheet with the switch on', () => {
  it('is the rows, not the old chips', () => {
    const h = renderToStaticMarkup(<BrowseFilterSheet state={DEFAULT_BROWSE} presets={presets} onApply={noop} onClose={noop} count={23} />);
    expect(h).toContain('aria-label="Filter problems"');
    expect(h).toContain('data-filter-rows');
    expect(h).not.toContain('role="radiogroup"');
    expect(h).toMatch(/data-apply=""[^>]*>Show 23 problems</);
  });
});
