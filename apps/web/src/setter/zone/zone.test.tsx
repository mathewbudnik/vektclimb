import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SetterClimb } from '@vekt/shared';
import { FilterSheet, ListBar, ProgressBar, SelectBar } from './ZoneParts';
import { NO_FILTER, filterClimbs, filterLabel, hideCompleted, menuItems, setProgress, sortClimbs, splitMenu, toggleId, withPicked } from './zoneList';

const climb = (id: string, over: Partial<SetterClimb> = {}) => ({ id, grade: 3, colorId: 'red', status: 5, setterIds: [], tags: [], dateSet: 0, ...over }) as SetterClimb;
const noop = () => undefined;

describe('the ⋮ menu', () => {
  const base = { runByVekt: true, kind: 'current' as const, shown: { status: 'current' as const }, pending: null, hasClimbs: true };
  const ids = (o: Partial<Parameters<typeof menuItems>[0]>) => menuItems({ ...base, ...o }).map((i) => i.id);

  it('lists Plastic’s three first, then reset, fill-in and edit set', () => {
    expect(ids({})).toEqual(['print', 'stripColours', 'stripTags', 'reset', 'fill', 'editSet']);
    expect(menuItems(base).map((i) => i.label)).toEqual(['Print climb cards', 'Strip by color', 'Strip by tag', 'Reset wall', 'Fill-in', 'Edit set']);
  });

  it('only prints for a gym Plastic still runs', () => expect(ids({ runByVekt: false })).toEqual(['print']));

  it('a past set can be printed and its details edited, nothing else', () => expect(ids({ kind: 'past', shown: { status: 'past' } })).toEqual(['print', 'editSet']));

  it('no strips on an empty set', () => expect(ids({ hasClimbs: false })).toEqual(['print', 'reset', 'fill', 'editSet']));

  it('a wall with a plan offers the plan instead of a new reset', () => {
    expect(ids({ pending: { name: 'Geo 21' } })).toEqual(['print', 'stripColours', 'stripTags', 'fill', 'planned', 'editSet']);
    expect(menuItems({ ...base, pending: { name: 'Geo 21' } }).find((i) => i.id === 'planned')?.label).toBe('Planned set: Geo 21');
  });

  it('on a phone puts the header icons, the second publish, Plan a day and the Gym and Photo tabs first', () => {
    const phone = { selecting: false, tagging: false, canPick: true, finished: 3, planDay: true };
    expect(ids({ phone })).toEqual(['publishFinished', 'select', 'tagMode', 'planDay', 'wallTab', 'gymTab', 'settersTab', 'tagsTab', 'photoTab', 'refresh', 'print', 'stripColours', 'stripTags', 'reset', 'fill', 'editSet']);
    expect(menuItems({ ...base, phone }).find((i) => i.id === 'publishFinished')?.label).toBe('Publish the 3 finished');
    expect(ids({ phone: { ...phone, canPick: false, finished: null, planDay: false } }).slice(0, 7)).toEqual(['wallTab', 'gymTab', 'settersTab', 'tagsTab', 'photoTab', 'refresh', 'print']);
    expect(menuItems({ ...base, phone: { ...phone, selecting: true, tagging: true } }).filter((i) => i.id === 'select' || i.id === 'tagMode').map((i) => i.label)).toEqual(['Leave select mode', 'Leave tag mode']);
  });

  it('a bare wall can be reset and its cards printed', () => expect(ids({ shown: null, hasClimbs: false })).toEqual(['print', 'reset']));

  it('a short menu is shown whole; a long one leads with the day’s actions and puts the rest behind More', () => {
    const at = (o: Partial<Parameters<typeof menuItems>[0]>) => {
      const { main, rest } = splitMenu(menuItems({ ...base, ...o }));
      return [main.map((i) => i.id), rest.map((i) => i.id)];
    };
    expect(at({})).toEqual([['print', 'stripColours', 'stripTags', 'reset', 'fill', 'editSet'], []]);
    const phone = { selecting: false, tagging: false, canPick: true, finished: null, planDay: false };
    expect(at({ phone, canDelete: true })).toEqual([
      ['select', 'tagMode', 'fill', 'stripColours', 'reset'],
      ['wallTab', 'gymTab', 'settersTab', 'tagsTab', 'photoTab', 'refresh', 'print', 'stripTags', 'editSet', 'delete'],
    ]);
  });

  it('an admin’s last row deletes the set or plan shown', () => {
    expect(menuItems({ ...base, canDelete: true }).at(-1)?.label).toBe('Delete this set');
    expect(menuItems({ ...base, canDelete: true, shown: { status: 'pending' } }).at(-1)?.label).toBe('Delete this plan');
    expect(menuItems({ ...base, canDelete: true, runByVekt: false }).map((i) => i.id)).toEqual(['print']);
  });
});

describe('select mode', () => {
  it('toggles a pick on and off', () => {
    expect(toggleId(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggleId(['a', 'b'], 'a')).toEqual(['b']);
  });

  it('the bar counts the picks; Select all is off once all are picked, Deselect while none are', () => {
    const all = renderToStaticMarkup(<SelectBar count={3} total={3} onAll={noop} onNone={noop} onClose={noop} />);
    expect(all).toContain('3 selected');
    expect(all).toMatch(/disabled="">Select all/);
    const none = renderToStaticMarkup(<SelectBar count={0} total={3} onAll={noop} onNone={noop} onClose={noop} />);
    expect(none).toMatch(/disabled="">Deselect/);
    expect(none).toContain('aria-label="Leave select mode"');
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
    const placed = [climb('x', { pos: 2 }), climb('y', { pos: null, pin: null }), climb('z', { pos: 0 })];
    expect(sortClimbs(placed, 'wall', 'asc', colors).map((c) => c.id)).toEqual(['z', 'x', 'y']);
  });

  it('filters by colour, setter and tag, every group at once', () => {
    expect(filterClimbs(climbs, NO_FILTER)).toHaveLength(3);
    expect(filterClimbs(climbs, { ...NO_FILTER, colorIds: ['blue'] }).map((c) => c.id)).toEqual(['a', 'c']);
    expect(filterClimbs(climbs, { ...NO_FILTER, colorIds: ['blue'], setterIds: ['s1'] }).map((c) => c.id)).toEqual(['a']);
    expect(filterClimbs(climbs, { ...NO_FILTER, tags: ['terrain-slab'] }).map((c) => c.id)).toEqual(['b']);
    expect(filterLabel(NO_FILTER)).toBe('Filter not set');
    expect(filterLabel({ ...NO_FILTER, colorIds: ['blue'], tags: ['x'] })).toBe('2 filters on');
  });

  it('filters by grade and by status, exact values, alongside the other groups', () => {
    expect(filterClimbs(climbs, { ...NO_FILTER, grades: [1, 5] }).map((c) => c.id)).toEqual(['a', 'b']);
    expect(filterClimbs(climbs, { ...NO_FILTER, statuses: [1] }).map((c) => c.id)).toEqual(['b']);
    expect(filterClimbs(climbs, { ...NO_FILTER, statuses: [5], colorIds: ['blue'], grades: [3] }).map((c) => c.id)).toEqual(['c']);
    expect(filterClimbs([climb('n', { grade: null })], { ...NO_FILTER, grades: [3] })).toHaveLength(0);
    expect(filterLabel({ ...NO_FILTER, grades: [1, 2], statuses: [5] })).toBe('3 filters on');
  });

  it('a picked value stays in the sheet after the last climb with it changes, so it can be turned off', () => {
    expect(withPicked([5], [1])).toEqual([1, 5]);
    expect(withPicked([3, 1], [1])).toEqual([1, 3]);
    expect(withPicked(['blue'], ['red'])).toEqual(['blue', 'red']);
  });

  it('Hide Completed keeps only the climbs short of Complete', () => {
    expect(hideCompleted(climbs, true).map((c) => c.id)).toEqual(['b']);
    expect(hideCompleted(climbs, false)).toHaveLength(3);
  });

  it('shows the count and the toggle', () => {
    const html = renderToStaticMarkup(<ListBar filter={NO_FILTER} onFilter={noop} sort="grade" onSort={noop} dir="asc" onDir={noop} hide onHide={noop} count={17} />);
    expect(html).toContain('Filter not set');
    expect(html).toContain('Hide completed');
    expect(html).toMatch(/role="switch"[^>]*checked=""/);
    expect(html).toMatch(/>17<\/span> climbs/);
    expect(html).toContain('Asc');
  });

  it('the filter sheet lists Grade, Colour, Setter, Status as Plastic does, then Tag', () => {
    const html = renderToStaticMarkup(
      <FilterSheet filter={{ ...NO_FILTER, grades: [3] }} onChange={noop} onClose={noop} grades={[{ value: 1, label: 'V1' }, { value: 3, label: 'V3' }]} statuses={[{ value: 1, label: 'Not set' }, { value: 5, label: 'Complete' }]} colorIds={[]} colors={new Map()} setters={[{ id: 's1', name: 'Sam' }]} tags={['terrain-slab']} gymTags={[]} />,
    );
    const at = (w: string) => html.indexOf(`>${w}</legend>`);
    expect(at('Grade')).toBeLessThan(at('Setter'));
    expect(at('Setter')).toBeLessThan(at('Status'));
    expect(at('Status')).toBeLessThan(at('Tag'));
    // The kit's row (fields.tsx CheckRow on SheetRow) puts its title in a span.
    expect(html).toMatch(/aria-pressed="true"[^>]*><span[^>]*>V3</);
    expect(html).toMatch(/aria-pressed="false"[^>]*><span[^>]*>V1</);
    expect(html).toContain('Not set');
  });
});

describe('the progress bar', () => {
  it('counts climbs at Complete or past it, out of every climb in the set', () => {
    expect(setProgress([climb('a', { status: 1 }), climb('b', { status: 5 }), climb('c', { status: 6 }), climb('d', { status: 7 })])).toEqual({ done: 3, total: 4 });
    expect(setProgress([])).toEqual({ done: 0, total: 0 });
  });

  it('fills to the share done and says it in words', () => {
    const html = renderToStaticMarkup(<ProgressBar done={3} total={4} />);
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-valuenow="3"');
    expect(html).toContain('aria-valuemax="4"');
    expect(html).toContain('aria-label="3 of 4 climbs complete"');
    expect(html).toContain('width:75%');
  });

  it('shows nothing for a set with no climbs', () => expect(renderToStaticMarkup(<ProgressBar done={0} total={0} />)).toBe(''));
});
