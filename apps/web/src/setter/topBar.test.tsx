// The setter top bar cleanup (2026-12-16): the gym chip's name and menu, the map's round Filter button, the card bar's
// Sort sheet, the strip rows in the filter sheet, and Plan a day's one way in (the Assignment day list).
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DateSheet } from './AssignmentScreen';
import { gymMenu, shortGymName } from './SetterShell';
import { MapFilterButton, MapFilterSheet, SortButton, SortSheet } from './zone/MapParts';
import { NO_MAP_FILTER } from './zone/zoneList';

const noop = () => undefined;

describe('the gym chip', () => {
  it('says the short name the climber map uses, else the setter API name', () => {
    expect(shortGymName({ slug: 'sst', name: 'Momentum Silver Street' })).toBe('Silver Street');
    expect(shortGymName({ slug: 'memorial', name: 'Momentum Memorial City' })).toBe('Memorial City');
    expect(shortGymName({ slug: 'elsewhere', name: 'Somewhere Else' })).toBe('Somewhere Else');
    expect(shortGymName(undefined)).toBe('VEKT setter');
  });

  it('menu: Notices first with the unread count, then Switch gym (more than one gym) and Sign out; no Back to VEKT', () => {
    const rows = gymMenu(3, 2, true);
    expect(rows.map((g) => g.map((r) => r.id))).toEqual([['notices'], ['switch', 'out']]);
    expect(rows[0]![0]!.detail).toBe('3 new');
    expect(gymMenu(12, 1, true)[0]![0]!.detail).toBe('9+ new');
    expect(gymMenu(0, 1, true)).toEqual([[{ id: 'notices', label: 'Notices', icon: 'bell' }], [{ id: 'out', label: 'Sign out', icon: 'logoutBoxR' }]]);
    expect(gymMenu(0, 1, false)).toEqual([[{ id: 'notices', label: 'Notices', icon: 'bell' }]]);
    expect(JSON.stringify(gymMenu(2, 3, true))).not.toContain('Back to VEKT');
  });

  it('on the gym list (no gym yet) the menu still signs out, with no Notices', () => {
    expect(gymMenu(0, 2, true, false).map((g) => g.map((r) => r.id))).toEqual([['switch', 'out']]);
  });
});

describe('the map', () => {
  it('Filter is a round button with no words, and a dot only while a filter is on', () => {
    const off = renderToStaticMarkup(<MapFilterButton filter={NO_MAP_FILTER} count={40} onClick={noop} />);
    expect(off).toContain('aria-label="Filter"');
    expect(off).not.toContain('data-on-dot');
    expect(off).not.toContain('Filter not set');
    const on = renderToStaticMarkup(<MapFilterButton filter={{ ...NO_MAP_FILTER, gem: true }} count={1} onClick={noop} />);
    expect(on).toContain('data-on-dot');
    expect(on).toMatch(/aria-label="Filter: [^"]*, 1 climb"/);
  });

  const sheet = (strip?: { scope: string; onPick: () => void }) =>
    renderToStaticMarkup(<MapFilterSheet filter={NO_MAP_FILTER} onChange={noop} onClose={noop} kinds={['boulder']} walls={[]} colors={[]} setters={[]} tags={[]} gymTags={[]} strip={strip} />);

  it('the strip rows sit at the foot of the filter sheet, for a gym VEKT runs', () => {
    const html = sheet({ scope: 'every wall', onPick: noop });
    expect(html).toContain('Strip climbs on every wall');
    expect(html.indexOf('Gem')).toBeLessThan(html.indexOf('data-menu="stripColours"'));
    expect(html).toContain('data-menu="stripTags"');
    expect(sheet()).not.toContain('data-menu="strip');
  });
});

describe('the cards bar', () => {
  it('Sort is one round button; its icon shows the direction and a dot shows completed climbs are hidden', () => {
    const asc = renderToStaticMarkup(<SortButton sort="grade" asc hide={false} onClick={noop} />);
    expect(asc).toContain('aria-label="Sort: Grade, ascending"');
    expect(asc).not.toContain('data-on-dot');
    const desc = renderToStaticMarkup(<SortButton sort="wall" asc={false} hide onClick={noop} />);
    expect(desc).toContain('aria-label="Sort: Left to right, descending, completed hidden"');
    expect(desc).toContain('data-on-dot');
  });

  it('the Sort sheet holds the order, which way, and Hide completed', () => {
    const html = renderToStaticMarkup(<SortSheet sort="date" onSort={noop} asc={false} onAsc={noop} hide onHide={noop} onClose={noop} />);
    for (const w of ['Left to right', 'Grade', 'Colour', 'Status', 'Date set', 'Ascending', 'Descending', 'Hide completed']) expect(html).toContain(w);
    expect(html).toMatch(/aria-pressed="true"[^>]*><span[^>]*>Date set</);
    expect(html).toMatch(/aria-pressed="true"[^>]*>(<span[^>]*><\/span>)?<span[^>]*>Descending/);
    expect(html).toMatch(/role="switch"[^>]*checked=""/);
  });
});

describe('Plan a day', () => {
  it('is the first row of the Assignment day list, only for a gym VEKT runs', () => {
    const html = renderToStaticMarkup(<DateSheet days={[]} today="2026-12-16" date="2026-12-16" onPick={noop} onClose={noop} onPlan={noop} />);
    expect(html).toContain('data-plan-day');
    expect(html.indexOf('Plan a day')).toBeLessThan(html.indexOf('Today'));
    expect(renderToStaticMarkup(<DateSheet days={[]} today="2026-12-16" date="2026-12-16" onPick={noop} onClose={noop} />)).not.toContain('Plan a day');
  });

  it('has no other way in on the Map, the Gym page or a wall’s ⋮ (each went to /plan with no date, which loops back to Assignment)', () => {
    const src = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');
    expect(src('./GymScreen.tsx')).not.toContain('/setter/$gym/plan');
    expect(src('./zone/zoneList.ts')).not.toContain("'planDay'");
    expect(src('./WallScreen.tsx')).not.toContain('planDay');
  });
});

describe('the picked look', () => {
  it('is one pink token with aubergine words, used by the tab bar, chips, tabs and segments', () => {
    const tokens = readFileSync(new URL('../styles/tokens.css', import.meta.url), 'utf8');
    expect(tokens).toMatch(/--select: #FF4FA3;/);
    expect(tokens).toMatch(/--on-select: #1A0B3D;/);
    const src = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');
    for (const f of ['./SetterShell.tsx', './fields.tsx', './zone/ZoneTabs.tsx', './zone/ZoneParts.tsx']) expect(src(f)).toContain('var(--select)');
    expect(src('./fields.tsx')).not.toMatch(/aria-(pressed|selected):!bg-fg/);
    expect(src('./CalendarScreen.tsx')).toContain("selected ? 'bg-[var(--select)] text-[var(--on-select)]'");
  });
});
