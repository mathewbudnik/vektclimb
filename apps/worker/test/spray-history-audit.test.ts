// S5: every history reader decides what spray sends do. A reader listed in SPRAY_HISTORY_READERS imports spray/history; the ones
// left out (named in the plan's Rulings) never mention spray_logs, so nothing reads a spray send by accident.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SPRAY_HISTORY_READERS } from '../src/spray/history';

const SRC = join(__dirname, '..', 'src');
const read = (p: string) => readFileSync(join(SRC, p), 'utf8');
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith('.ts') ? [relative(SRC, p)] : [];
  });

describe('spray history readers', () => {
  it('lists real files, each of which imports spray/history', () => {
    expect(SPRAY_HISTORY_READERS.length).toBeGreaterThan(0);
    for (const file of SPRAY_HISTORY_READERS) {
      const text = read(file);
      expect(text, file).toMatch(/from '(\.\.?\/)+(spray\/)?history'|from '\.\/history'|from '(\.\.\/)+spray\/history'|from '\.\/spray\/history'/);
    }
  });
  it('feed/milestones.ts leaves spray sends out of grade milestones', () => {
    expect(read('feed/milestones.ts')).toMatch(/sendRows\([^)]*\{ spray: false \}\)/);
  });
  it('no other file outside spray/ reads spray_logs', () => {
    const allowed = new Set([...SPRAY_HISTORY_READERS, 'purge.ts', 'routes/export.ts', 'db/schema.ts']);
    const offenders = walk(SRC).filter((f) => !f.startsWith('spray/') && !allowed.has(f) && /spray_logs/.test(read(f)));
    expect(offenders).toEqual([]);
  });
});
