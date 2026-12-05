import { readdirSync, statSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

describe('mini helix frames', () => {
  for (const theme of ['light', 'dark']) {
    test(`${theme} frames are complete and small`, () => {
      const dir = new URL(`../../public/assets/helix-mini/${theme}/`, import.meta.url);
      const names = readdirSync(dir).sort();
      expect(names).toEqual(
        [
          ...Array.from({ length: 51 }, (_, i) => `f${String(i).padStart(2, '0')}.webp`),
          ...Array.from({ length: 17 }, (_, i) => `s${String(i + 1).padStart(2, '0')}.webp`),
        ].sort(),
      );
      const total = names.reduce((n, f) => n + statSync(new URL(f, dir)).size, 0);
      // 504x640 frames, sharp up to a 320 px helix at 2x (the send gauge); a play fetches at most 35 of them.
      expect(total).toBeLessThanOrEqual(900 * 1024);
    });
  }
});
