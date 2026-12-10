// Track C on the web: the tag as data and as markup, the sheet grid, the CSV links, and the wording helpers.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_TAG_SETTINGS, rollUp, tagLink, type SetterClimb, type SetterColor, type TagSettings } from '@vekt/shared';
import { csvHref } from '../apiData';
import { hideGradesLine } from './ClimberViewSettings';
import { QrSvg, Tag } from './CardsScreen';
import { untriedShare } from './EngagementTab';
import { leanLine } from './FeedbackTab';
import { grid, pages, tagContent } from './tagLayout';

const red: SetterColor = { id: 'red', name: 'Red', hex: '#e11d48', hex2: null, gradeStart: null, gradeEnd: null, sort: 0, family: 'warm' };
const climb = (over: Partial<SetterClimb> = {}): SetterClimb => ({
  id: 'c1', setId: 's1', wallId: 'w1', colorId: 'red', grade: 4, status: 5, setterIds: ['ana'], tags: ['holds-crimp', 'terrain-slab', 'movement-dyno'],
  risk: 0, intensity: 0, complexity: 0, notes: null, name: null, gem: true, benchmark: false, points: null, pin: null,
  dateSet: Date.UTC(2026, 11, 3, 12), live: true, stripped: false, version: 1, claimedBy: null, stretch: null, pos: null, ...over,
});
const ctx = { gymSlug: 'sst', wallId: 'w1', wallLine: 'Comp Wall 15', colors: [red], staffNames: new Map([['ana', 'Ana']]), setDate: Date.UTC(2026, 11, 1, 12), tags: [] };
const all: TagSettings = { ...DEFAULT_TAG_SETTINGS, fields: { setters: true, dateSet: true, style: true, gem: true } };

describe('a tag', () => {
  it('by default shows only the grade, the colour, the QR and the wall line', () => {
    expect(tagContent(climb(), ctx, DEFAULT_TAG_SETTINGS)).toEqual({
      id: 'c1',
      grade: 'V4',
      colorName: 'Red',
      hex: '#e11d48',
      hex2: null,
      wallLine: 'Comp Wall 15',
      qr: 'https://vektclimb.com/?gym=sst&wall=w1',
      extras: [],
    });
    const html = renderToStaticMarkup(<Tag t={tagContent(climb(), ctx, DEFAULT_TAG_SETTINGS)} layout="wide" />);
    expect(html).toContain('V4');
    expect(html).toContain('Comp Wall 15');
    expect(html).toContain('>Red</span>'); // the colour's name, written on the band
    expect(html).toContain('background:#e11d48');
    expect(html).toContain('<svg viewBox');
    expect(html).not.toContain('Ana');
  });

  it('prints a rope wall route grade on the 5.x scale', () => {
    expect(tagContent(climb({ grade: 8 }), { ...ctx, kind: 'rope' }, DEFAULT_TAG_SETTINGS).grade).toBe('5.10b');
    expect(tagContent(climb({ grade: null }), { ...ctx, kind: 'rope' }, DEFAULT_TAG_SETTINGS).grade).toBe('5.?');
  });

  it('adds setters, date set, style and gem when the gym turns them on', () => {
    expect(tagContent(climb(), ctx, all).extras).toEqual([
      { key: 'setters', text: 'Ana' },
      { key: 'dateSet', text: 'Set Dec 3' },
      { key: 'style', text: 'crimp, slab' },
      { key: 'gem', text: 'Gem' },
    ]);
    // Nothing to print: no line.
    expect(tagContent(climb({ setterIds: [], tags: [], gem: false, dateSet: null }), ctx, all).extras).toEqual([{ key: 'dateSet', text: 'Set Dec 1' }]);
  });

  it('prints V? and "No colour" with a white band for a climb without them, and splits a two-colour band', () => {
    const t = tagContent(climb({ grade: null, colorId: null }), ctx, DEFAULT_TAG_SETTINGS);
    expect([t.grade, t.colorName, t.hex]).toEqual(['V?', 'No colour', null]);
    const two = tagContent(climb(), { ...ctx, colors: [{ ...red, hex2: '#111111' }] }, DEFAULT_TAG_SETTINGS);
    expect(renderToStaticMarkup(<Tag t={two} layout="small" />)).toContain('linear-gradient(90deg, #e11d48 50%, #111111 50%)');
  });

  it('opens its wall on its gym\'s map', () => {
    expect(tagLink('sst', 'w 1')).toBe('https://vektclimb.com/?gym=sst&wall=w%201');
    const svg = renderToStaticMarkup(<QrSvg text={tagLink('sst', 'w1')} />);
    expect(svg).toContain('aria-label="QR code for https://vektclimb.com/?gym=sst&amp;wall=w1"');
    expect(svg.match(/h1v1h-1z/g)!.length).toBeGreaterThan(100);
  });
});

describe('sheets', () => {
  it('fits each layout on A4 and Letter', () => {
    expect(grid('wide', 'a4')).toEqual({ cols: 2, rows: 4 });
    expect(grid('narrow', 'a4')).toEqual({ cols: 3, rows: 2 });
    expect(grid('small', 'a4')).toEqual({ cols: 3, rows: 6 });
    expect(grid('wide', 'letter')).toEqual({ cols: 2, rows: 4 });
  });
  it('splits tags into pages', () => {
    expect(pages([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(pages([], 8)).toEqual([]);
  });
});

describe('wording and links', () => {
  it('a CSV link keeps the filter and drops empty params', () => {
    expect(csvHref('sst', 'climbs.csv', { filter: 'harder', sort: 'grade', dir: 'desc' })).toBe('/api/setter/gyms/sst/export/climbs.csv?filter=harder&sort=grade&dir=desc');
    expect(csvHref('sst', 'feedback.csv', { mine: undefined })).toBe('/api/setter/gyms/sst/export/feedback.csv');
  });
  it('says what climbers see for each hide setting, for boulders and for ropes', () => {
    expect(hideGradesLine(0, 'boulder')).toBe('Climbers see every boulder grade as soon as a set is up.');
    expect(hideGradesLine(7, 'boulder')).toBe('On the climber map, a new set\'s boulders are listed as ungraded for its first 7 days, then their grades from day 8.');
    expect(hideGradesLine(1, 'boulder')).toContain('first day, then their grades from day 2');
    expect(hideGradesLine(-1, 'boulder')).toBe('Climbers never see boulder grades on the map. Every boulder is listed as ungraded.');
    expect(hideGradesLine(0, 'rope')).toBe('Climbers see every route grade as soon as a set is up.');
    expect(hideGradesLine(14, 'rope')).toBe('On the climber map, a new set\'s routes are listed as ungraded for its first 14 days, then their grades from day 15.');
    expect(hideGradesLine(-1, 'rope')).toBe('Climbers never see route grades on the map. Every route is listed as ungraded.');
  });
  it('reads the climbers\' grade against the set grade', () => {
    expect(leanLine({ grade: 3, consensus: 4, votes: { harder: 2, asSet: 1, easier: 0 } })).toBe('Climbers say V4: harder (3 votes)');
    expect(leanLine({ grade: 3, consensus: null, votes: { harder: 0, asSet: 0, easier: 1 } })).toBe('Climbers lean easier (1 vote)');
    expect(leanLine({ grade: 3, consensus: null, votes: { harder: 0, asSet: 0, easier: 0 } })).toBe('No grade votes yet');
  });
  it('rolls the Climbs tab up by wall and by setter', () => {
    const rows = [
      { wallName: 'Cave', setters: ['Ana', 'Bo'], sends: 2, tries: 1 },
      { wallName: 'Cave', setters: [], sends: 0, tries: 0 },
      { wallName: 'Arch', setters: ['Ana'], sends: 1, tries: 0 },
    ];
    expect(rollUp(rows, 'wall')).toEqual([
      { key: 'Cave', climbs: 2, sends: 2, tries: 1, untried: 1 },
      { key: 'Arch', climbs: 1, sends: 1, tries: 0, untried: 0 },
    ]);
    expect(rollUp(rows, 'setter').map((r) => [r.key, r.climbs])).toEqual([['Ana', 2], ['Bo', 1], ['No setter', 1]]);
    expect(untriedShare({ liveClimbs: 8, untriedLive: 2 })).toBe(25);
  });
});
