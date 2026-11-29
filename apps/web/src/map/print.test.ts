import { defaultInk, INKS, inkHex, tint, type InkId, type LayerStateDTO } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import type { Face } from '@vekt/geometry';
import { contrast, PALETTE } from '../styles/palette';
import { COLOR, blendAxis, blendStops, climberHex, individualInks, inkFor, readableInk } from './print';

const layer = (over: Partial<LayerStateDTO>): LayerStateDTO => ({
  key: 'w:BASE',
  unit: 'w',
  unitKind: 'wall',
  tier: 'BASE',
  holder: null,
  heldPct: 0.5,
  contested: false,
  fading: false,
  standings: [],
  ...over,
});
const holder = (userId: string) => ({ userId, displayName: userId });
const me = { userId: 'me', crewUserIds: new Set(['me', 'pal']) };

describe('inkFor', () => {
  it('you hold: cobalt faces and top', () => {
    expect(inkFor(layer({ holder: holder('me') }), me)).toEqual({ faces: 'c', top: 'c' });
  });
  it('a crewmate holds: cobalt', () => {
    expect(inkFor(layer({ holder: holder('pal') }), me)).toEqual({ faces: 'c', top: 'c' });
  });
  it('someone else holds: vermilion', () => {
    expect(inkFor(layer({ holder: holder('rival') }), me)).toEqual({ faces: 'v', top: 'v' });
  });
  it('contested with you in the top two: both inks', () => {
    const standings = [
      { userId: 'rival', displayName: 'r', live: 9 },
      { userId: 'me', displayName: 'm', live: 8 },
    ];
    expect(inkFor(layer({ holder: holder('rival'), contested: true, standings }), me)).toEqual({ faces: 'both', top: 'both' });
  });
  it('no holder: ink faces and an open top', () => {
    expect(inkFor(layer({}), me)).toEqual({ faces: 'k', top: null });
    expect(inkFor(undefined, me)).toEqual({ faces: 'k', top: null });
  });
  it('signed out and someone holds: vermilion', () => {
    expect(inkFor(layer({ holder: holder('rival') }), { userId: null, crewUserIds: new Set() })).toEqual({ faces: 'v', top: 'v' });
  });
  it('the TV has no viewer: held walls print cobalt, contested both', () => {
    const tv = { userId: null, crewUserIds: new Set<string>(), tv: true };
    expect(inkFor(layer({ holder: holder('rival') }), tv)).toEqual({ faces: 'c', top: 'c' });
    expect(inkFor(layer({ holder: holder('rival'), contested: true }), tv)).toEqual({ faces: 'both', top: 'both' });
  });
});

const st = (userId: string, live: number, ink?: InkId | null) => ({ userId, displayName: userId, live, ...(ink !== undefined && { ink }) });
const hold = (userId: string, ink?: InkId | null) => ({ userId, displayName: userId, ...(ink !== undefined && { ink }) });
const outsider = { userId: 'zed', crewUserIds: new Set<string>() };

describe('individualInks', () => {
  it('single holder is one ink', () => {
    const l = layer({ holder: hold('ua', 'pink'), standings: [st('ua', 300, 'pink')] });
    expect(individualInks(l, outsider)).toMatchObject({ a: '#FF48B0', b: null, share: 1, aUser: 'ua', bUser: null });
  });
  it('share by top two', () => {
    const l = layer({ holder: hold('ua', 'pink'), standings: [st('ua', 300, 'pink'), st('ub', 200, 'sunflower')] });
    const b = individualInks(l, outsider)!;
    expect(b.share).toBeCloseTo(0.6);
    expect(b.b).toBe('#FFB511');
  });
  it('holder-not-top', () => {
    const l = layer({ holder: hold('ua', 'pink'), standings: [st('ub', 320, 'sunflower'), st('ua', 300, 'pink')] });
    const b = individualInks(l, outsider)!;
    expect(b.aUser).toBe('ua');
    expect(b.bUser).toBe('ub');
    expect(b.share).toBeCloseTo(0.484, 3);
  });
  it('viewer is indigo', () => {
    const l = layer({ holder: hold('ua', 'pink'), standings: [st('ua', 300, 'pink'), st('ub', 200, 'sunflower')] });
    expect(individualInks(l, { userId: 'ub', crewUserIds: new Set() })!.b).toBe('#6F00FF');
  });
  it('signed-out-no-indigo', () => {
    const l = layer({ holder: hold('ua', 'pink'), standings: [st('ua', 300, 'pink'), st('ub', 200, 'sunflower')] });
    const b = individualInks(l, { userId: null, crewUserIds: new Set() })!;
    expect(b.a).not.toBe('#6F00FF');
    expect(b.b).not.toBe('#6F00FF');
  });
  it('hidden is grey', () => {
    const l = layer({ holder: hold('ua', 'pink'), standings: [st('ua', 300, 'pink'), st('ub', 200, null)] });
    expect(individualInks(l, outsider)!.b).toBe('#8C8A84');
  });
  it('missing-ink-uses-default', () => {
    const l = layer({ holder: hold('ua'), standings: [st('ua', 300), st('ub', 200)] });
    const b = individualInks(l, outsider)!;
    expect(b.a).toBe(inkHex(defaultInk('ua')));
    expect(b.b).toBe(inkHex(defaultInk('ub')));
  });
  it('same ink tints the runner-up', () => {
    const l = layer({ holder: hold('ua', 'teal'), standings: [st('ua', 300, 'teal'), st('ub', 200, 'teal')] });
    expect(individualInks(l, outsider)!.b).toBe(tint('#00838A'));
  });
  it('no-holder-contested', () => {
    const l = layer({ contested: true, standings: [st('ua', 100, 'pink'), st('ub', 100, 'sunflower')] });
    const b = individualInks(l, outsider)!;
    expect(b.aUser).toBe('ua');
    expect(b.share).toBe(0.5);
  });
  it('the TV has no you', () => {
    const l = layer({ holder: hold('ua', 'pink'), standings: [st('ua', 300, 'pink')] });
    expect(individualInks(l, { userId: 'ua', crewUserIds: new Set(), tv: true })!.a).toBe('#FF48B0');
  });
  it('a wall nobody holds (faded standings, not contested) stays open', () => {
    const l = layer({ standings: [st('ua', 0, 'pink'), st('ub', 0, 'sunflower')] });
    expect(individualInks(l, outsider)).toBeNull();
  });
  it('a climber hidden for the viewer prints grey even with a server ink', () => {
    const l = layer({ holder: hold('ua', 'pink'), standings: [st('ua', 300, 'pink'), st('ub', 200, 'sunflower')] });
    const b = individualInks(l, { ...outsider, hiddenIds: new Set(['ua', 'ub']) })!;
    expect(b.a).toBe('#8C8A84');
    expect(b.b).toBe(tint('#8C8A84'));
    expect(climberHex('ua', 'pink', { ...outsider, hiddenIds: new Set(['ua']) })).toBe('#8C8A84');
  });
  it('the viewer never greys themselves', () => {
    expect(climberHex('me', 'pink', { userId: 'me', crewUserIds: new Set(['me']), hiddenIds: new Set(['me']) })).toBe('#6F00FF');
  });
  it('no holder and no standings is null', () => {
    expect(individualInks(layer({}), outsider)).toBeNull();
    expect(individualInks(undefined, outsider)).toBeNull();
  });
});

describe('blendStops', () => {
  it('clamps the 0.5-wide band to [0, 1]', () => {
    const [a0, a1] = blendStops(0.6);
    expect(a0).toBeCloseTo(0.35);
    expect(a1).toBeCloseTo(0.85);
    expect(blendStops(0.1)[0]).toBe(0);
    expect(blendStops(0.1)[1]).toBeCloseTo(0.35);
    expect(blendStops(1)[0]).toBeCloseTo(0.75);
    expect(blendStops(1)[1]).toBe(1);
  });
});

describe('blendAxis', () => {
  const side = (key: string, x: number, extra: Partial<Face> = {}): Face => ({
    key,
    cap: false,
    shade: 0,
    depth: 0,
    pts: [[x, 0], [x + 10, 0], [x + 10, -20], [x, -20]],
    ...extra,
  });
  const run = [side('0.0', 0), side('0.1', 10), side('0.2', 20)];

  it('runs between the outer base corners, starting at the first face', () => {
    expect(blendAxis(run)).toEqual([[0, 0], [30, 0]]);
  });
  it('keeps the orientation when the faces arrive in another order', () => {
    expect(blendAxis([...run].reverse())).toEqual([[0, 0], [30, 0]]);
  });
  it('ignores caps and floors', () => {
    const cap = side('c', 500, { cap: true });
    const floor = side('f', -500, { floor: true });
    expect(blendAxis([cap, floor, ...run])).toEqual([[0, 0], [30, 0]]);
  });
  it('falls back to a unit run with no side faces', () => {
    expect(blendAxis([])).toEqual([[0, 0], [1, 0]]);
  });
});

describe('COLOR', () => {
  it('prints open ink in the theme text colour, so a turn never floods dark', () => {
    expect(COLOR.k).toBe('var(--fg)');
  });
});

describe('readableInk against either canvas', () => {
  const inks = INKS.map((i) => i.hex);
  for (const bg of [PALETTE.light.bg, PALETTE.dark.bg])
    it(`every ink clears 4.5:1 on ${bg}`, () => {
      for (const ink of inks) expect(contrast(readableInk(ink, bg), bg), ink).toBeGreaterThanOrEqual(4.5);
    });
  for (const t of ['light', 'dark'] as const)
    it(`every ink clears 4.5:1 on the ${t} canvas and tile at once`, () => {
      for (const ink of inks) {
        const out = readableInk(ink, PALETTE[t].bg);
        expect(contrast(out, PALETTE[t].bg), ink).toBeGreaterThanOrEqual(4.5);
        expect(contrast(out, PALETTE[t].tile), ink).toBeGreaterThanOrEqual(4.5);
      }
    });
  it('lightens indigo on the dark canvas', () => {
    const out = readableInk('#6F00FF', PALETTE.dark.bg);
    expect(contrast(out, PALETTE.dark.bg)).toBeGreaterThanOrEqual(4.5);
    expect(out).not.toBe('#6F00FF');
  });
});
