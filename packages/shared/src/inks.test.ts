import { describe, expect, it } from 'vitest';
import { LayerStateSchema } from './api';
import { defaultInk, INKS, InkIdSchema, tint } from './inks';

describe('inks', () => {
  it('lists the eight palette ids in order and never the indigo or rival red', () => {
    expect(INKS.map((i) => i.id)).toEqual(['teal', 'pink', 'sunflower', 'green', 'orange', 'aqua', 'burgundy', 'blue']);
    for (const ink of INKS) expect(['#6F00FF', '#F15060']).not.toContain(ink.hex.toUpperCase());
  });

  it('gives a stable default per user that spreads across the palette', () => {
    expect(defaultInk('user-123')).toBe(defaultInk('user-123'));
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l'];
    expect(new Set(ids.map(defaultInk)).size).toBeGreaterThanOrEqual(4);
  });

  it('tints toward paper by a rounded channel-wise mean', () => {
    expect(tint('#00838A')).toBe('#7ABBBC');
  });

  it('rejects indigo as an ink id', () => {
    expect(InkIdSchema.safeParse('indigo').success).toBe(false);
  });

  it('parses a layer from an older server that sends no ink', () => {
    const layer = LayerStateSchema.parse({
      key: 'w1:CORE',
      unit: 'w1',
      unitKind: 'wall',
      tier: 'CORE',
      holder: { userId: 'u1', displayName: 'Ann' },
      heldPct: 0.5,
      contested: false,
      fading: false,
      standings: [{ userId: 'u1', displayName: 'Ann', live: 3 }],
    });
    expect(layer.holder?.ink).toBeUndefined();
    expect(layer.standings[0]?.ink).toBeUndefined();
  });
});
