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
  // The files that may touch spray_logs or import spray/history besides the readers, by path. A new file has to be added here on purpose.
  const OTHER_USERS = ['purge.ts', 'routes/export.ts', 'spray/browse.ts', 'spray/leaderboard.ts', 'spray/lists.ts', 'spray/problems.ts', 'spray/reset.ts', 'spray/routes.ts', 'spray/social.ts'];
  // S6: reset.ts and routes.ts count live sends (the reset warning, the removed-hold check) with SPRAY_SEND_LIVE; neither shows a send.
  // S7: lists.ts counts the viewer's own live sends for list progress (`4 of 12 sent`) with SPRAY_SEND_LIVE and shows no one else's.
  // leaderboard.ts counts live sends per climber (SPRAY_SEND_LIVE) under its own exclusions; it shows no send.
  const IMPORTS_HISTORY = /from '(\.\.?\/)+(spray\/)?history'|from '\.\/history'|from '(\.\.\/)+spray\/history'|from '\.\/spray\/history'/;
  it('no file outside the readers and the named spray code reads spray_logs', () => {
    const allowed = new Set([...SPRAY_HISTORY_READERS, ...OTHER_USERS, 'db/schema.ts', 'spray/history.ts']);
    expect(walk(SRC).filter((f) => !allowed.has(f) && /spray_logs/.test(read(f)))).toEqual([]);
  });
  it('no file outside the readers and the named spray code imports spray/history', () => {
    const allowed = new Set([...SPRAY_HISTORY_READERS, ...OTHER_USERS, 'spray/history.ts']);
    expect(walk(SRC).filter((f) => !allowed.has(f) && IMPORTS_HISTORY.test(read(f)))).toEqual([]);
  });
});
