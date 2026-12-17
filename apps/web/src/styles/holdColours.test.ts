// The one hold palette (packages/shared/src/holdColours.ts) against the gyms' real colours and the CSS tokens.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HOLD_PAINT, holdFamily, type HoldFamily } from '@vekt/shared';

const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');
/** Every hold colour a gym fixture uses (the climbs' first and second colours), each once. */
const coloursOf = (fixture: string): string[] => {
  const gym = JSON.parse(readFileSync(new URL(`../../e2e/fixtures/${fixture}`, import.meta.url), 'utf8')) as { climbs: { holdColor: string; holdColor2: string | null }[] };
  return [...new Set(gym.climbs.flatMap((c) => [c.holdColor, c.holdColor2]).filter((h): h is string => !!h).map((h) => h.toLowerCase()))];
};

describe("each gym's hold colours", () => {
  for (const fixture of ['sst-gym.json', 'memorial-gym.json']) {
    it(`${fixture}: no two colours get the same paint`, () => {
      const colours = coloursOf(fixture);
      expect(colours.length).toBeGreaterThan(5);
      const paints = colours.map((h) => HOLD_PAINT[holdFamily(h)!].fill);
      expect(new Set(paints).size, colours.join(' ')).toBe(colours.length);
    });
  }
});

describe('--hold-* tokens', () => {
  it('match the palette, family by family', () => {
    for (const f of Object.keys(HOLD_PAINT) as HoldFamily[]) expect(css, f).toContain(`--hold-${f}: ${HOLD_PAINT[f].fill};`);
    expect(css).toContain(`--hold-black-edge: ${HOLD_PAINT.black.edge};`);
  });
});
