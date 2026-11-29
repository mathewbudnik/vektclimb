import { describe, expect, it } from 'vitest';
import type { Pads } from '@vekt/shared';
import { buildPadsSql } from '../src/db/pads';

const pads: Pads = { 'sst-r1': { outline: [[0, 0], [4, 0], [4, 4]], lips: [] } };

describe('buildPadsSql', () => {
  it('is a single UPDATE of gyms.pads_json for the slug', () => {
    const sql = buildPadsSql('sst', pads);
    expect(sql).toBe(`UPDATE gyms SET pads_json = '${JSON.stringify(pads)}' WHERE slug = 'sst';\n`);
  });
  it('rejects an outline with fewer than 3 points', () => {
    expect(() => buildPadsSql('sst', { 'sst-r1': { outline: [[0, 0], [1, 1]], lips: [] } })).toThrow();
  });
});
