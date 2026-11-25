import type { LayerStateDTO } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { initials, markerFor, markerName } from './areaMarker';
import type { Area, Who } from './territoryCopy';

const area = (holder: string | null, name = 'Arch / Zone 1 / Zone 2 / Zone 3'): Area => ({ regionId: 'r1', name, holder, counts: holder ? { [holder]: 3 } : {}, open: 1 });
const layer = (o: Partial<LayerStateDTO> = {}) => ({ contested: false, fading: false, ...o }) as LayerStateDTO;
const SIDES: Who['sides'] = { me: { name: 'Ada Climber', crew: false }, crew1: { name: 'Low Tide', crew: true }, lou: { name: 'Lou', crew: false } };
const SOLO: Who = { sides: SIDES, mine: 'me', crewed: false };
const CREW: Who = { sides: SIDES, mine: 'crew1', crewed: true };

describe('markerName', () => {
  it('keeps the first wall of a mixed area, with no "and N more"', () => {
    expect(markerName('Arch / Zone 1 / Zone 2 / Zone 3')).toBe('Arch');
    expect(markerName('Portside / Starboard')).toBe('Portside');
  });
  it('keeps zone ranges and set names', () => {
    expect(markerName('Zone 6 / Zone 7 / Zone 8')).toBe('Zones 6–8');
    expect(markerName('Middle island')).toBe('Middle island');
  });
});

describe('initials', () => {
  it('one letter for one word, two for a longer name', () => {
    expect(initials('Lou')).toBe('L');
    expect(initials('Low Tide')).toBe('LT');
    expect(initials('ada climber')).toBe('AC');
    expect(initials('  ')).toBe('?');
  });
});

describe('markerFor', () => {
  it('an open area: dashed, no initial, "Open"', () => {
    expect(markerFor(area(null), [layer()], SOLO)).toEqual({ name: 'Arch', initial: null, ink: 'k', holder: 'Open', status: null });
  });
  it('you hold it on your own', () => {
    expect(markerFor(area('me'), [layer()], SOLO)).toMatchObject({ initial: 'AC', ink: 'c', holder: 'You hold' });
  });
  it('your crew holds it: the crew initials in your ink', () => {
    expect(markerFor(area('crew1'), [layer()], CREW)).toMatchObject({ initial: 'LT', ink: 'c', holder: 'Your crew holds' });
  });
  it('a rival holds it', () => {
    expect(markerFor(area('lou'), [layer()], SOLO)).toMatchObject({ initial: 'L', ink: 'v', holder: 'Lou holds' });
  });
  it('signed out: names only, everyone in rival ink', () => {
    expect(markerFor(area('me'), [layer()], { sides: SIDES, mine: null })).toMatchObject({ ink: 'v', holder: 'Ada Climber holds' });
  });
  it('contested if any wall is, and that beats fading', () => {
    expect(markerFor(area('lou'), [layer(), layer({ contested: true })], SOLO).status).toBe('contested');
    expect(markerFor(area('lou'), [layer({ fading: true }), layer({ contested: true })], SOLO).status).toBe('contested');
    expect(markerFor(area('lou'), [layer({ fading: true }), undefined], SOLO).status).toBe('fading');
    expect(markerFor(area('lou'), [undefined], SOLO).status).toBeNull();
  });
});
