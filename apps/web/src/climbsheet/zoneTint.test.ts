import { describe, expect, it } from 'vitest';
import type { GymPayload } from '@vekt/shared';
import { shownGym } from '../map/model';
import { wallTops } from '../map/wallTops';
import fixture from '../../e2e/fixtures/sst-gym.json';
import { fillFor, KIT_ACCENT, ON_ACCENT, onFill, zoneAccent } from './zoneTint';

const TURQUOISE = '#79C1B4';
const SKY = '#7FBAD9';
const PEARL = '#DBD7D2';

describe('zoneAccent', () => {
  it('gives Silver Street its wall colours: Comp, Geo and Arch teal, Hummingbird and Wave blue, Pearl white', () => {
    expect(zoneAccent('sst', 'Comp Wall 13')).toBe(TURQUOISE);
    expect(zoneAccent('sst', 'Geo 21')).toBe(TURQUOISE);
    expect(zoneAccent('sst', 'Arch 2')).toBe(TURQUOISE);
    expect(zoneAccent('sst', 'Hummingbird 6')).toBe(SKY);
    expect(zoneAccent('sst', 'Wave Wall 4')).toBe(SKY);
    expect(zoneAccent('sst', 'Pearl Starboard')).toBe(PEARL);
    expect(zoneAccent('sst', 'Pearl Portside')).toBe(PEARL);
  });

  it("reads Plastic's own names the same as the shown ones", () => {
    expect(zoneAccent('sst', 'Zone 13')).toBe(TURQUOISE);
    expect(zoneAccent('sst', 'Zone 6')).toBe(SKY);
    expect(zoneAccent('sst', 'Starboard')).toBe(PEARL);
  });

  it('matches the coloured wall top of every Silver Street wall on the map', () => {
    const payload = shownGym('sst', fixture as unknown as GymPayload);
    const tops = wallTops('sst', payload.walls);
    expect(tops.size).toBeGreaterThan(10);
    for (const w of payload.walls) expect(zoneAccent('sst', w.name), w.name).toBe(tops.get(w.id)?.colour ?? null);
  });

  it('has no colour where the gym gave none (Memorial) and gives every Katy wall its maroon', () => {
    expect(zoneAccent('memorial', 'Zone 3')).toBeNull();
    expect(zoneAccent('katy', 'Anything')).toBe('#D29094');
    expect(zoneAccent('nowhere', 'Comp Wall 13')).toBeNull();
    expect(zoneAccent('sst', 'Entryway')).toBeNull();
  });
});

describe('fillFor', () => {
  it("is the zone's accent, else the kit's own fill", () => {
    expect(fillFor('sst', 'Pearl Starboard')).toBe(PEARL);
    expect(fillFor('memorial', 'Zone 3')).toBe(KIT_ACCENT);
  });
});

describe('onFill', () => {
  it("is the kit's own ink on the kit's pink, and the near-black on a wall's colour", () => {
    expect(onFill(KIT_ACCENT)).toBe('var(--on-select)');
    expect(onFill(PEARL)).toBe(ON_ACCENT);
  });
});
