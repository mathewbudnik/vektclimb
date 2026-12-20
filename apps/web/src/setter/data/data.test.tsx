// Track C on the web: the printed tag as data and on paper, the CSV links, and the wording helpers.
import { describe, expect, it } from 'vitest';
import { rollUp, type GymClimb, type GymPayload, type RealGrades } from '@vekt/shared';
import { csvHref } from '../apiData';
import { hideGradesLine } from './ClimberViewSettings';
import { untriedShare } from './EngagementTab';
import { leanLine } from './FeedbackTab';
import { GRID, PAGE, SIZES, newWalls, pages, tagLayout, tagSize, tagsOf, type Measure } from './tagLayout';

const climb = (over: Partial<GymClimb> = {}): GymClimb => ({
  id: 'c1', wallId: 'w1', setId: 's1', grade: 'V4', gradeNumeric: 4, holdColor: '#fc0d1b', holdColor2: '#fc0d1b', spatialIndex: 0, isFeature: false, faName: null,
  setAt: Date.UTC(2026, 11, 18, 23, 30), tags: [], ...over,
});
const gym = (climbs: GymClimb[]) => ({ gym: { slug: 'sst' }, walls: [{ id: 'w1', name: 'Zone 15' }, { id: 'w2', name: 'Zone 3' }], climbs }) as unknown as GymPayload;
const tagsFor = (climbs: GymClimb[], grades: RealGrades = Object.fromEntries(climbs.map((c) => [c.id, c.gradeNumeric === null ? null : { label: c.grade, numeric: c.gradeNumeric }]))) => tagsOf(gym(climbs), grades, nameOf);
const nameOf = (n: string) => n.replace('Zone', 'Comp Wall');
/** About what the tag font measures: half an em a letter, three quarters of it at its narrowest. */
const measure: Measure = (text) => [text.length * 0.4, text.length * 0.53];

describe('printed tags', () => {
  it('carry the grade, the color, the wall, the date set and a QR to the wall: no setter, no color name', () => {
    expect(tagsFor([climb()]).tags).toEqual([
      { id: 'c1', wallId: 'w1', grade: 'V4', color: expect.any(String), color2: null, wall: 'Comp Wall 15', date: 'Dec 18, 2026', setAt: Date.UTC(2026, 11, 18, 23, 30), qr: 'https://vektclimb.com/?gym=sst&wall=w1' },
    ]);
  });
  it("read the date in the gym's zone: 7 pm on Dec 18 in Houston is Dec 18", () => {
    expect(tagsFor([climb({ setAt: Date.UTC(2026, 11, 19, 1) })]).tags[0]!.date).toBe('Dec 18, 2026');
  });
  it('run wall by wall, left to right, and leave out and count climbs with no grade', () => {
    const r = tagsFor([climb({ id: 'b', wallId: 'w2' }), climb({ id: 'a2', spatialIndex: 2 }), climb({ id: 'a1', spatialIndex: 1 }), climb({ id: 'x', grade: 'V?', gradeNumeric: null })]);
    expect(r.tags.map((t) => t.id)).toEqual(['a1', 'a2', 'b']);
    expect([...r.ungraded]).toEqual([['w1', 1]]);
  });
  it('print the real grade while the climber map hides it', () => {
    expect(tagsFor([climb({ grade: 'V?', gradeNumeric: null })], { c1: { label: 'V7', numeric: 7 } }).tags[0]!.grade).toBe('V7');
  });
  it('split the color bar only for a real two-color hold', () => {
    expect(tagsFor([climb({ holdColor2: '#376bfb' })]).tags[0]!.color2).toBeTruthy();
  });
  it('know the walls set in the last 7 days', () => {
    const now = Date.UTC(2026, 11, 20);
    expect(newWalls(tagsFor([climb(), climb({ id: 'old', wallId: 'w2', setAt: Date.UTC(2026, 10, 1) })]).tags, now)).toEqual(['w1']);
  });
});

describe('the tag on paper', () => {
  const cases = SIZES.flatMap((size) => ['V0', 'V13', '5.10b'].map((grade) => [size, grade] as const));
  it.each(cases)('%i a sheet, %s: portrait, nothing in the top third, nothing over the edge or over anything else', (size, grade) => {
    const { w, h } = tagSize(size);
    const l = tagLayout(size, { grade, wall: 'Pearl Starboard', date: 'Dec 18, 2026' }, measure);
    expect(h).toBeGreaterThan(w);
    for (const b of [l.band, l.grade, l.qr, ...l.lines]) {
      expect(b.y).toBeGreaterThanOrEqual(h / 3);
      expect(b.x + b.w).toBeLessThanOrEqual(w + 1e-9);
      expect(b.y + b.h).toBeLessThanOrEqual(h + 1e-9);
    }
    const info = Math.max(l.qr.y + l.qr.h, ...l.lines.map((x) => x.y + x.h));
    expect(info).toBeLessThanOrEqual(l.grade.y);
    expect(l.grade.y).toBeGreaterThanOrEqual(h / 2 - 1e-9); // the grade sits low
    expect(l.grade.y + l.grade.h).toBeLessThan(l.band.y);
  });
  it('fills a letter sheet exactly', () => {
    for (const size of SIZES) {
      const { cols, rows } = GRID[size];
      expect(cols * rows).toBe(size);
      expect(cols * tagSize(size).w + (cols - 1) * PAGE.gap + 2 * PAGE.margin).toBeCloseTo(PAGE.w);
      expect(rows * tagSize(size).h + (rows - 1) * PAGE.gap + 2 * PAGE.margin).toBeCloseTo(PAGE.h);
    }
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
