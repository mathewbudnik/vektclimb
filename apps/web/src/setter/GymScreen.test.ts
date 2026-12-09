// The map page's two pure pieces: what a tap on a wall does, and the order of the cards under the map.
import { describe, expect, it } from 'vitest';
import type { SetterClimb } from '@vekt/shared';
import { cardOrder, tapWall } from './GymScreen';
import { SORTS } from './zone/zoneList';

describe('tapping a wall on the map', () => {
  it('picks a wall on the first tap', () => expect(tapWall(null, 'w11')).toEqual({ kind: 'select', wallId: 'w11' }));
  it('opens the picked wall on a second tap', () => expect(tapWall('w11', 'w11')).toEqual({ kind: 'open', wallId: 'w11' }));
  it('moves the pick to another wall instead of opening it', () => expect(tapWall('w11', 'w12')).toEqual({ kind: 'select', wallId: 'w12' }));
  it('select then open, in order', () => {
    let selected: string | null = null;
    const opened: string[] = [];
    for (const id of ['w4', 'w11', 'w11']) {
      const tap = tapWall(selected, id);
      if (tap.kind === 'open') opened.push(tap.wallId);
      else selected = tap.wallId;
    }
    expect(selected).toBe('w11');
    expect(opened).toEqual(['w11']);
  });
});

const climb = (id: string, o: Partial<SetterClimb> = {}): SetterClimb =>
  ({ id, colorId: null, grade: null, status: 1, dateSet: null, pos: null, pin: null, stripped: false, ...o }) as SetterClimb;
const colours: Record<string, string> = { y: 'Yellow', p: 'Purple' };
const name = (id: string | null) => (id ? colours[id] ?? '' : '');
const ids = (cs: SetterClimb[]) => cs.map((c) => c.id);

describe('the cards under the map', () => {
  const climbs = [
    climb('a', { pos: 3, grade: 5, colorId: 'y', dateSet: 30, status: 5 }),
    climb('b', { pos: 1, grade: 1, colorId: 'p', dateSet: 10 }),
    climb('c', { pos: 2, grade: null, colorId: 'y', dateSet: 20 }),
    climb('gone', { pos: 0, stripped: true }),
  ];
  it('leaves stripped climbs off, as the map does', () => expect(ids(cardOrder(climbs, 'wall', true, false, name))).not.toContain('gone'));
  it('runs left to right by default, and reverses for Desc', () => {
    expect(ids(cardOrder(climbs, 'wall', true, false, name))).toEqual(['b', 'c', 'a']);
    expect(ids(cardOrder(climbs, 'wall', false, false, name))).toEqual(['a', 'c', 'b']);
  });
  it('sorts by grade with no grade last either way', () => {
    expect(ids(cardOrder(climbs, 'grade', true, false, name))).toEqual(['b', 'a', 'c']);
    expect(ids(cardOrder(climbs, 'grade', false, false, name))).toEqual(['a', 'b', 'c']);
  });
  it('sorts by date set and by colour name, ties in wall order', () => {
    expect(ids(cardOrder(climbs, 'date', true, false, name))).toEqual(['b', 'c', 'a']);
    expect(ids(cardOrder(climbs, 'colour', true, false, name))).toEqual(['b', 'a', 'c']);
  });
  it('offers the wall page\'s sort list, status included', () => {
    expect(SORTS.map((s) => s.label)).toEqual(['Left to right', 'Grade', 'Colour', 'Status', 'Date set']);
    expect(ids(cardOrder(climbs, 'status', true, false, name))).toHaveLength(3);
  });
  it('Hide Completed leaves out Complete and later', () => expect(ids(cardOrder(climbs, 'wall', true, true, name))).toEqual(['b', 'c']));
});
