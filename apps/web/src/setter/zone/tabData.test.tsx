// The zone page's tabs (Plastic's Map · Wall · Gym · Setters · Tags · Photo): which tab is remembered, the numbers each
// tab draws, and what each tab shows, including the plain line when it has nothing to draw.
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SetterClimb, SetterColor } from '@vekt/shared';
import { ZONE_TABS, readZoneTab, setterCards, tagCounts, wallStats, writeZoneTab } from './tabData';
import { ZoneTabs } from './ZoneTabs';
import { StatsView } from './StatsTab';
import { SettersView } from './SettersTab';
import { TagsView } from './TagsTab';

const colour = (id: string, name: string, hex: string): SetterColor => ({ id, name, hex, hex2: null, gradeStart: null, gradeEnd: null, sort: 0, family: 'warm' }) as SetterColor;
const COLORS = [colour('red', 'Red', '#e11d48'), colour('blue', 'Blue', '#2563eb')];
const climb = (id: string, over: Partial<SetterClimb> = {}) => ({ id, grade: 3, colorId: 'red', status: 5, setterIds: [], tags: [], dateSet: 0, gem: false, pin: null, ...over }) as SetterClimb;
const noop = () => undefined;

function stubStorage(start: Record<string, string> = {}) {
  const store = new Map(Object.entries(start));
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
  return store;
}
afterEach(() => vi.unstubAllGlobals());

describe('the tab list', () => {
  it('is Plastic’s order, without RIC', () => {
    expect(ZONE_TABS.map((t) => t.label)).toEqual(['Map', 'Wall', 'Gym', 'Setters', 'Tags', 'Photo']);
  });
});

describe('the remembered tab', () => {
  it('opens on Map the first time', () => {
    stubStorage();
    expect(readZoneTab()).toBe('map');
  });

  it('comes back as it was left, on every wall', () => {
    stubStorage();
    writeZoneTab('setters');
    expect(readZoneTab()).toBe('setters');
  });

  it('falls back to Map on a value it doesn’t know', () => {
    stubStorage({ 'vekt.setter.zoneTab': 'ric' });
    expect(readZoneTab()).toBe('map');
  });

  it('opens on Map when storage is blocked', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } });
    expect(readZoneTab()).toBe('map');
    expect(() => writeZoneTab('gym')).not.toThrow();
  });
});

describe('wallStats', () => {
  it('counts this set’s climbs per grade, split by colour', () => {
    const s = wallStats([climb('a', { grade: 2 }), climb('b', { grade: 2, colorId: 'blue' }), climb('c', { grade: 4 })], COLORS, 'boulder');
    expect(s!.total).toBe(3);
    expect(s!.bars.find((b) => b.grade === 2)!.parts.map((p) => [p.paint.key, p.count])).toEqual([['red', 1], ['blue', 1]]);
    expect(s!.colours.map((c) => [c.paint.name, c.count])).toEqual([['Red', 2], ['Blue', 1]]);
  });

  it('is null for a set with no climbs', () => expect(wallStats([], COLORS, 'boulder')).toBeNull());
});

describe('setterCards', () => {
  const staff = new Map([['s1', 'Ana'], ['s2', 'Ben']]);

  it('one card per setter, most climbs first; a co-set climb counts for both', () => {
    const cards = setterCards([climb('a', { setterIds: ['s1', 's2'], grade: 4 }), climb('b', { setterIds: ['s1'], grade: 4, gem: true }), climb('c', { setterIds: ['s2'], grade: 1, colorId: 'blue' })], staff, COLORS);
    expect(cards.map((c) => [c.name, c.count])).toEqual([['Ana', 2], ['Ben', 2]]);
    expect(cards[0]!.spread).toEqual({ '4': 2 });
    expect(cards[0]!.gems).toBe(1);
    expect(cards[0]!.topGrade).toBe(4);
    expect(cards[0]!.topColour).toBe('Red');
  });

  it('a setter no longer on the staff list reads Former staff', () => {
    expect(setterCards([climb('a', { setterIds: ['gone'] })], staff, COLORS)[0]!.name).toBe('Former staff');
  });

  it('climbs with no setter get their own card, last', () => {
    const cards = setterCards([climb('a', { setterIds: ['s1'] }), climb('b'), climb('c'), climb('d')], staff, COLORS);
    expect(cards.map((c) => [c.name, c.count])).toEqual([['Ana', 1], ['No setter yet', 3]]);
  });

  it('a climb with no grade counts under "none"', () => {
    expect(setterCards([climb('a', { setterIds: ['s1'], grade: null })], staff, COLORS)[0]!.spread).toEqual({ none: 1 });
  });
});

describe('tagCounts', () => {
  const climbs = [climb('a', { tags: ['holds-crimp', 'movement-drop-knee'] }), climb('b', { tags: ['holds-crimp'] }), climb('c', { tags: ['terrain-slab'] }), climb('d')];

  it('counts each tag, most used first, with its group', () => {
    expect(tagCounts(climbs).rows.map((r) => [r.group, r.label, r.count])).toEqual([['holds', 'crimp', 2], ['terrain', 'slab', 1], ['movement', 'drop knee', 1]]);
  });

  it('lists the groups in use and the climbs with no tag', () => {
    const t = tagCounts(climbs);
    expect(t.groups).toEqual(['terrain', 'holds', 'movement']); // the tag sheet's order
    expect(t.untagged).toBe(1);
  });
});

describe('ZoneTabs', () => {
  const panels = { map: <p>the map</p>, wall: <p>the wall chart</p>, gym: <p>the gym chart</p>, setters: <p>the setters</p>, tags: <p>the tags</p>, photo: <p>the photo</p> };

  it('draws six tabs, marks the chosen one and shows only its panel', () => {
    const html = renderToStaticMarkup(<ZoneTabs tab="gym" onTab={noop} panels={panels} />);
    expect(html.match(/role="tab"/g)).toHaveLength(6);
    expect(html).toMatch(/aria-selected="true"[^>]*>Gym</);
    expect(html).toContain('the gym chart');
    expect(html).not.toContain('the map');
    expect(html).toContain('role="tabpanel"');
  });
});

describe('the Wall and Gym tabs', () => {
  const stats = wallStats([climb('a', { grade: 2 }), climb('b', { grade: 2 }), climb('c', { grade: 2 }), climb('d', { grade: 2 }), climb('e', { grade: 6 })], COLORS, 'boulder');

  it('draw the grade chart and the colour chart', () => {
    const html = renderToStaticMarkup(<StatsView stats={stats} kind="boulder" targets={null} empty="nothing" />);
    expect(html).toContain('Climbs per grade, split by hold colour');
    expect(html).toContain('Climbs per hold colour');
    expect(html).toContain('5 climbs');
  });

  it('say where the set is off its targets', () => {
    const html = renderToStaticMarkup(<StatsView stats={stats} kind="boulder" targets={{ '2': 1, '6': 1, '8': 1 }} empty="nothing" />);
    expect(html).toContain('Against the targets');
  });

  it('show a plain line with no climbs', () => {
    expect(renderToStaticMarkup(<StatsView stats={null} kind="boulder" targets={null} empty="No climbs on this set." />)).toContain('No climbs on this set.');
  });
});

describe('the Setters tab', () => {
  it('a card per setter with their count and spread', () => {
    const cards = setterCards([climb('a', { setterIds: ['s1'], grade: 4 })], new Map([['s1', 'Ana']]), COLORS);
    const html = renderToStaticMarkup(<SettersView cards={cards} kind="boulder" />);
    expect(html).toContain('Ana');
    expect(html).toContain('1 climb');
    expect(html).toContain('Most set: V4');
    expect(html).toContain('Climbs per grade: V4 1');
  });

  it('a plain line with no climbs', () => expect(renderToStaticMarkup(<SettersView cards={[]} kind="boulder" />)).toContain('No climbs on this set.'));
});

describe('the Tags tab', () => {
  const t = tagCounts([climb('a', { tags: ['holds-crimp'] }), climb('b', { tags: ['terrain-slab'] })]);

  it('every tag with its count, and a group picker', () => {
    const html = renderToStaticMarkup(<TagsView counts={t} group="all" onGroup={noop} />);
    expect(html).toContain('crimp');
    expect(html).toContain('slab');
    expect(html).toContain('capitalize'); // "heel hook" reads "Heel Hook", as on the tag sheet
    expect(html).toMatch(/aria-pressed="true"[^>]*>All</);
    expect(html).toContain('Holds');
  });

  it('a group shows only its tags', () => {
    const html = renderToStaticMarkup(<TagsView counts={t} group="holds" onGroup={noop} />);
    expect(html).toContain('crimp');
    expect(html).not.toContain('>slab<');
  });

  it('a plain line when nothing is tagged', () => {
    expect(renderToStaticMarkup(<TagsView counts={tagCounts([climb('a')])} group="all" onGroup={noop} />)).toContain('No climb on this set has a tag yet.');
  });
});

describe('the Photo tab', () => {
  it('says so when photos are off, instead of a blank panel', async () => {
    const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
    const { MEDIA_KEYS } = await import('../apiMedia');
    const { PhotoTab } = await import('./PhotoTab');
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    qc.setQueryData(MEDIA_KEYS.status, false);
    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <PhotoTab slug="sst" wall={{ id: 'w' } as never} set={{ id: 's1' } as never} role="setter" />
      </QueryClientProvider>,
    );
    expect(html).toContain('Set photos aren’t switched on for this gym yet.');
  });
});
