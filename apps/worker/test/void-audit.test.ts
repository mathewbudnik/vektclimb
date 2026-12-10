// K6: every worker source file that reads or writes `ascents` has to have made a decision about deleted sends.
// A history reader uses NOT_VOID / REPEAT_LIVE (or names ascent_voids); a game or ledger reader is listed below on purpose.
// A new reader of `ascents` fails here until someone decides which it is.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '..', 'src');

/** Read every row on purpose: territory, placement, XP, bounties, FA and scout rights, the log's own checks, the purge. */
const GAME_READERS = new Set([
  'bounties.ts', // bounty sends per climb and wall
  'characters.ts', // active climbers per tier, who defends a wall
  'db/snapshot.ts', // seed guard counts ascents
  'gym-room.ts', // territory rebuild, hold release, bounty claims
  'placement.ts', // tier window (not recomputed down)
  'purge.ts', // account purge (removes ascent_voids first)
  'inbox/items.ts', // also names ascent_voids; its gym list reads every row on purpose
  'routes/fa.ts', // first counting send is the FA holder
  'routes/gym.ts', // may this climber scout a climb they sent
  'routes/log.ts', // XP once per climb, dedupe, prior sends, hourly cap
  'routes/me.ts', // unlock counts and FA rights
  'routes/reactions.ts', // owner of an ascent a reaction targets
  'routes/scout.ts', // scout rights
  'routes/ascents.ts', // the delete and edit routes themselves
  'routes/sessionDetail.ts', // owner note lookup by ids the filtered list already holds
  'routes/tags.ts', // names NOT_VOID for the tag check; the note PUT skips voided rows itself
  'sets/fresh.ts', // fresh-set bar
  'sets/lifecycle.ts', // set close-out ledger
  'setter/climbs.ts', // a climb someone sent is not free to rewrite
]);

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : [];
  });

describe('ascents readers and deleted sends', () => {
  it('every file that touches ascents either filters voids or is a listed game reader', () => {
    const touching = files(SRC)
      .map((p) => ({ path: relative(SRC, p), text: readFileSync(p, 'utf8') }))
      .filter((f) => /(FROM|JOIN|UPDATE)\s+ascents\b/i.test(f.text) && f.path !== 'voids.ts');
    expect(touching.length).toBeGreaterThan(10);
    const undecided = touching.filter((f) => !/NOT_VOID|REPEAT_LIVE|ascent_voids/.test(f.text) && !GAME_READERS.has(f.path)).map((f) => f.path);
    expect(undecided).toEqual([]);
  });

  it('the game-reader list holds no stale file names', () => {
    const present = new Set(files(SRC).map((p) => relative(SRC, p)));
    expect([...GAME_READERS].filter((p) => !present.has(p))).toEqual([]);
  });
});
