import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SetterClimb } from '@vekt/shared';
import { ListBar, SelectBar, ZoneMenu, Pickable } from './ZoneParts';
import { NO_FILTER, filterClimbs, filterLabel, hideCompleted, initials, menuItems, sortClimbs, toggleId } from './zoneList';

const climb = (id: string, over: Partial<SetterClimb> = {}) => ({ id, grade: 3, colorId: 'red', status: 5, setterIds: [], tags: [], dateSet: 0, ...over }) as SetterClimb;
const noop = () => undefined;

describe('the ⋮ menu', () => {
  const base = { runByVekt: true, kind: 'current' as const, shown: { status: 'current' as const }, pending: null, hasClimbs: true };
  const ids = (o: Partial<Parameters<typeof menuItems>[0]>) => menuItems({ ...base, ...o }).map((i) => i.id);

  it('lists Plastic’s three first, then reset, fill-in and edit set', () => {
    expect(ids({})).toEqual(['print', 'stripColours', 'stripTags', 'reset', 'fill', 'editSet']);
    expect(menuItems(base).map((i) => i.label)).toEqual(['Print climb cards', 'Strip by colours', 'Strip by tags', 'Reset wall', 'Fill-in', 'Edit set']);
  });

  it('only prints for a gym Plastic still runs', () => expect(ids({ runByVekt: false })).toEqual(['print']));

  it('a past set can be printed and its details edited, nothing else', () => expect(ids({ kind: 'past', shown: { status: 'past' } })).toEqual(['print', 'editSet']));

  it('no strips on an empty set', () => expect(ids({ hasClimbs: false })).toEqual(['print', 'reset', 'fill', 'editSet']));

  it('a wall with a plan offers the plan instead of a new reset', () => {
    expect(ids({ pending: { name: 'Geo 21' } })).toEqual(['print', 'stripColours', 'stripTags', 'fill', 'planned', 'editSet']);
    expect(menuItems({ ...base, pending: { name: 'Geo 21' } }).find((i) => i.id === 'planned')?.label).toBe('Planned set: Geo 21');
  });

  it('a bare wall can be reset and its cards printed', () => expect(ids({ shown: null, hasClimbs: false })).toEqual(['print', 'reset']));

  it('renders each row as a button, with the delete row last', () => {
    const html = renderToStaticMarkup(<ZoneMenu items={menuItems(base)} onPick={noop} onClose={noop} last={<button type="button">Delete this set</button>} />);
    expect(html.match(/data-menu="/g)).toHaveLength(6);
    expect(html.indexOf('Print climb cards')).toBeLessThan(html.indexOf('Strip by colours'));
    expect(html.lastIndexOf('Edit set')).toBeLessThan(html.indexOf('Delete this set'));
  });
});

describe('select mode', () => {
  it('toggles a pick on and off', () => {
    expect(toggleId(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggleId(['a', 'b'], 'a')).toEqual(['b']);
  });

  it('the bar counts the picks; Select All is off once all are picked, Deselect while none are', () => {
    const all = renderToStaticMarkup(<SelectBar count={3} total={3} onAll={noop} onNone={noop} onClose={noop} />);
    expect(all).toContain('3 selected');
    expect(all).toMatch(/disabled="">Select All/);
    const none = renderToStaticMarkup(<SelectBar count={0} total={3} onAll={noop} onNone={noop} onClose={noop} />);
    expect(none).toMatch(/disabled="">Deselect/);
    expect(none).toContain('aria-label="Leave select mode"');
  });

  it('puts a checkbox on a card, ticked when picked', () => {
    const on = renderToStaticMarkup(<Pickable label="Red V3" selected onSelect={noop}><p>card</p></Pickable>);
    expect(on).toContain('aria-label="Select Red V3"');
    expect(on).toContain('checked=""');
    expect(renderToStaticMarkup(<Pickable label="Red V3" selected={false} onSelect={noop}><p>card</p></Pickable>)).not.toContain('checked=""');
  });
});

describe('the list bar', () => {
  const climbs = [climb('a', { grade: 5, colorId: 'blue', setterIds: ['s1'] }), climb('b', { grade: 1, status: 1, tags: ['terrain-slab'] }), climb('c', { grade: 3, colorId: 'blue', dateSet: 5 })];
  const colors = new Map([['red', { sort: 1 }], ['blue', { sort: 2 }]]);

  it('sorts by grade, up or down', () => {
    expect(sortClimbs(climbs, 'grade', 'asc', colors).map((c) => c.id)).toEqual(['b', 'c', 'a']);
    expect(sortClimbs(climbs, 'grade', 'desc', colors).map((c) => c.id)).toEqual(['a', 'c', 'b']);
  });

  it('sorts by colour with grade inside a colour, and by date set', () => {
    expect(sortClimbs(climbs, 'colour', 'asc', colors).map((c) => c.id)).toEqual(['b', 'c', 'a']);
    expect(sortClimbs(climbs, 'date', 'desc', colors).map((c) => c.id)[0]).toBe('c');
  });

  it('filters by colour, setter and tag, every group at once', () => {
    expect(filterClimbs(climbs, NO_FILTER)).toHaveLength(3);
    expect(filterClimbs(climbs, { ...NO_FILTER, colorIds: ['blue'] }).map((c) => c.id)).toEqual(['a', 'c']);
    expect(filterClimbs(climbs, { ...NO_FILTER, colorIds: ['blue'], setterIds: ['s1'] }).map((c) => c.id)).toEqual(['a']);
    expect(filterClimbs(climbs, { ...NO_FILTER, tags: ['terrain-slab'] }).map((c) => c.id)).toEqual(['b']);
    expect(filterLabel(NO_FILTER)).toBe('Filter not set');
    expect(filterLabel({ ...NO_FILTER, colorIds: ['blue'], tags: ['x'] })).toBe('2 filters on');
  });

  it('Hide Completed keeps only the climbs short of Complete', () => {
    expect(hideCompleted(climbs, true).map((c) => c.id)).toEqual(['b']);
    expect(hideCompleted(climbs, false)).toHaveLength(3);
  });

  it('shows the count and the toggle', () => {
    const html = renderToStaticMarkup(<ListBar filter={NO_FILTER} onFilter={noop} sort="grade" onSort={noop} dir="asc" onDir={noop} hide onHide={noop} count={17} />);
    expect(html).toContain('Filter not set');
    expect(html).toContain('Hide Completed');
    expect(html).toMatch(/role="switch"[^>]*checked=""/);
    expect(html).toMatch(/>17<\/span> Climbs/);
    expect(html).toContain('Asc');
  });

  it('initials for the setter avatar', () => {
    expect(initials('Jo Bloggs')).toBe('JB');
    expect(initials('Zachary')).toBe('ZA');
    expect(initials(' ')).toBe('?');
  });
});
