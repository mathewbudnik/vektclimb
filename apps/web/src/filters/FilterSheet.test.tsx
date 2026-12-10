import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { GymClimb } from '@vekt/shared';
import { FilterButton, FilterSheet } from './FilterSheet';
import { NO_FILTER } from './climbFilter';
import { changeFrom } from './FilterSheet';

const noop = () => {};
const climb = (id: string, over: Partial<GymClimb> = {}): GymClimb => ({
  id, wallId: 'w', setId: 's', grade: 'V3', gradeNumeric: 3, holdColor: '#e53935', holdColor2: null, spatialIndex: 0, isFeature: false, faName: null, setAt: null, tags: [], ...over,
});
const base = [climb('a'), climb('b', { gradeNumeric: 5, grade: 'V5', holdColor: '#1e88e5' }), climb('c', { gradeNumeric: 1, grade: 'V1' })];
const sheet = (over: Partial<Parameters<typeof FilterSheet>[0]> = {}) =>
  renderToStaticMarkup(<FilterSheet filter={NO_FILTER} climbs={base} signedIn onChange={noop} onClose={noop} {...over} />);

describe('FilterSheet', () => {
  it('is a modal dialog with the sections in order', () => {
    const html = sheet();
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    const at = ['Filters', 'Grade', 'Colour', 'Show', 'Order on a wall'].map((t) => html.indexOf(t));
    expect(at.every((n) => n >= 0)).toBe(true);
    expect([...at].sort((x, y) => x - y)).toEqual(at);
    expect(html).toContain('Left to right');
    expect(html).toContain('By grade');
    expect(html).toContain('New this week');
  });
  it('has no Tags section when no climb has tags, and one when some do', () => {
    expect(sheet()).not.toContain('Tags');
    const html = sheet({ climbs: [climb('a', { tags: ['movement-drop-knee'] })] });
    expect(html).toContain('Tags');
    expect(html).toContain('Drop knee');
  });
  it('shows Unsent only only when signed in', () => {
    expect(sheet()).toContain('Unsent only');
    expect(sheet({ signedIn: false })).not.toContain('Unsent only');
  });
  it('lists grades present with Any, and a chip per colour', () => {
    const html = sheet();
    expect(html).toContain('Any');
    expect(html).toContain('V1');
    expect(html).toContain('V5');
    expect(html).not.toContain('V2');
    expect(html).toContain('Red');
    expect(html).toContain('Blue');
  });
  it('the footer button reads for 0, 1 and 3 matches', () => {
    expect(sheet()).toContain('Show 3 climbs');
    expect(sheet({ filter: { ...NO_FILTER, gradeMin: 5 } })).toContain('Show 1 climb<');
    expect(sheet({ filter: { ...NO_FILTER, colors: ['Blue'], gradeMax: 1 } })).toContain('No climbs match');
  });
  it('Clear is disabled with nothing narrowing, enabled with a filter; an order alone is kept, not cleared', () => {
    const clear = (h: string) => /<button[^>]*>Clear<\/button>/.exec(h)![0];
    expect(clear(sheet())).toContain('disabled=""');
    expect(clear(sheet({ filter: { ...NO_FILTER, newOnly: true } }))).not.toContain('disabled=""');
    expect(clear(sheet({ filter: { ...NO_FILTER, order: 'grade' } }))).toContain('disabled=""');
  });
  it('says nothing about the game', () => {
    expect(sheet()).not.toMatch(/xp|territory|tier|holder/i);
  });
});

describe('grades and saved values', () => {
  it('labels grades from the climbs themselves, so rope grades read as rope grades', () => {
    const html = sheet({ climbs: [climb('a', { grade: '5.10b', gradeNumeric: 10 })] });
    expect(html).toContain('5.10b');
    expect(html).not.toContain('V10');
  });
  it('keeps a saved bound no climb has as a selected option', () => {
    const html = sheet({ filter: { ...NO_FILTER, gradeMin: 9 } });
    expect(html).toMatch(/<option value="9" selected="">V9<\/option>/);
  });
  it('drops tags that are not known styles', () => {
    const html = sheet({ climbs: [climb('a', { tags: ['movement-dyno', 'zzz-weird'] })] });
    expect(html).toContain('Dyno');
    expect(html).not.toContain('Weird');
  });
});

describe('changeFrom', () => {
  it('builds a change from the stored filter, so a saved colour with no climbs survives', () => {
    const stored = { ...NO_FILTER, colors: ['Blue'] };
    expect(changeFrom(stored, { newOnly: true })).toEqual({ ...stored, newOnly: true });
  });
  it('does not mutate the stored filter', () => {
    const stored = { ...NO_FILTER, colors: ['Blue'] };
    changeFrom(stored, { colors: ['Red'] });
    expect(stored.colors).toEqual(['Blue']);
  });
});

describe('FilterButton', () => {
  it('is named Filters with nothing on, and Filters, N on otherwise', () => {
    expect(renderToStaticMarkup(<FilterButton count={0} onClick={noop} />)).toContain('aria-label="Filters"');
    const on = renderToStaticMarkup(<FilterButton count={2} onClick={noop} />);
    expect(on).toContain('aria-label="Filters, 2 on"');
    expect(on).toContain('>2<');
  });
});
