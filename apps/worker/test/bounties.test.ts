// The bounties table and the 'bounty' xp-ledger kind (territory bounties spec).
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG } from '@vekt/engine';
import { claimClimbBounties, ensureBounties } from '../src/bounties';
import { migratedDb } from './d1';
import { addPlayer, DAY, fixture, NOW } from './sets-fixture';

const seed = () => {
  const db = migratedDb();
  db.exec(`insert into gyms (id, slug, name, timezone, lat, lng, open_hours_json, config_json) values ('g1', 'g1', 'G', 'America/Chicago', 0, 0, '{}', '{}')`);
  db.exec(`insert into players (id, display_name, created_at) values ('u1', 'Ana', 1)`);
  return db;
};

describe('bounties table', () => {
  it('accepts a row and defaults sealed to 0', () => {
    const db = seed();
    db.exec(`insert into bounties (id, gym_id, week_start, tier, kind, slot, wall_id, reward_xp, share_xp, created_at)
      values ('g1:100:CORE:h1', 'g1', 100, 'CORE', 'hold', 'h1', 'w1', 40, 0, 1)`);
    const row = db.prepare('select sealed, climb_id, void_at, settled_at from bounties').get();
    expect(row).toEqual({ sealed: 0, climb_id: null, void_at: null, settled_at: null });
  });

  it('rejects a kind other than hold or climb', () => {
    const db = seed();
    expect(() =>
      db.exec(`insert into bounties (id, gym_id, week_start, tier, kind, slot, wall_id, reward_xp, share_xp, created_at)
        values ('x', 'g1', 100, 'CORE', 'nope', 'h1', 'w1', 40, 0, 1)`),
    ).toThrow();
  });

  it('is indexed on (gym_id, week_start)', () => {
    const db = seed();
    const idx = db.prepare(`select sql from sqlite_master where type = 'index' and tbl_name = 'bounties' and sql is not null`).all() as { sql: string }[];
    expect(idx.some((i) => /gym_id.*week_start/.test(i.sql))).toBe(true);
  });
});

describe('xp_ledger kind bounty', () => {
  it('accepts a ledger row of kind bounty', () => {
    const db = seed();
    db.exec(`insert into xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) values ('bounty:b1', 'u1', 'g1', 50, 'bounty', 'b1', 1)`);
    expect(db.prepare(`select kind from xp_ledger where id = 'bounty:b1'`).get()).toEqual({ kind: 'bounty' });
  });
});

describe('claimClimbBounties', () => {
  const WEEK = Date.UTC(2026, 10, 16, 6);
  const cfg = DEFAULT_CONFIG;
  let n = 0;
  function setup() {
    const f = fixture();
    for (const u of ['u1', 'u2', 'u3']) addPlayer(f.db, u);
    const bounty = (climb: string, o: { tier?: string; slot?: string; sealed?: number; reward?: number; void?: boolean; week?: number } = {}) => {
      const id = `sst:${o.week ?? WEEK}:${o.tier ?? 'BASE'}:${o.slot ?? `c${++n}`}`;
      f.db.exec(`insert into bounties (id, gym_id, week_start, tier, kind, slot, wall_id, climb_id, sealed, reward_xp, share_xp, void_at, created_at)
        values ('${id}', 'sst', ${o.week ?? WEEK}, '${o.tier ?? 'BASE'}', 'climb', '${id.split(':').pop()}', 'w1', '${climb}', ${o.sealed ?? 0}, ${o.reward ?? 50}, 10, ${o.void ? NOW : 'null'}, 1)`);
      return id;
    };
    const s = (user: string, climb: string, o: { tier?: 'BASE' | 'CORE'; at?: number } = {}) => ({
      ascentId: `a-${user}-${climb}`, clientId: `c-${user}-${climb}`, userId: user, climbId: climb, tierAtSend: o.tier ?? ('BASE' as const), effectiveAt: o.at ?? NOW - 60_000,
    });
    const claim = (sends: ReturnType<typeof s>[]) => claimClimbBounties(f.env.DB, 'sst', sends, NOW, cfg);
    const ledger = () => f.db.prepare(`select id, user_id, xp, ref_id, created_at from xp_ledger where kind = 'bounty' order by id`).all();
    return { f, bounty, s, claim, ledger };
  }

  it('first counting send is the full 50, the second player gets the 10 share', async () => {
    const t = setup();
    const id = t.bounty('k1');
    expect(await t.claim([t.s('u1', 'k1')])).toEqual([{ bountyId: id, clientId: 'c-u1-k1', kind: 'full', xp: 50, sealed: false }]);
    expect(await t.claim([t.s('u2', 'k1')])).toEqual([{ bountyId: id, clientId: 'c-u2-k1', kind: 'share', xp: 10, sealed: false }]);
    expect(t.ledger()).toEqual([
      { id: `bounty:${id}`, user_id: 'u1', xp: 50, ref_id: id, created_at: NOW },
      { id: `bounty:${id}:u2`, user_id: 'u2', xp: 10, ref_id: id, created_at: NOW },
    ]);
  });

  it('two claims racing for different users produce exactly one full', async () => {
    const t = setup();
    t.bounty('k1');
    const [a, b] = await Promise.all([t.claim([t.s('u1', 'k1')]), t.claim([t.s('u2', 'k1')])]);
    const kinds = [...a, ...b].map((r) => r.kind).sort();
    expect(kinds).toEqual(['full', 'share']);
    expect(t.ledger().filter((r) => (r as { xp: number }).xp === 50)).toHaveLength(1);
  });

  it('a player with 2 fulls this week gets the share on a third, and the next player gets the full', async () => {
    const t = setup();
    t.bounty('k1'); t.bounty('k2'); t.bounty('k3');
    await t.claim([t.s('u1', 'k1')]);
    await t.claim([t.s('u1', 'k2')]);
    const [third] = await t.claim([t.s('u1', 'k3')]);
    expect(third).toMatchObject({ kind: 'share', xp: 10 });
    const [next] = await t.claim([t.s('u2', 'k3')]);
    expect(next).toMatchObject({ kind: 'full', xp: 50 });
  });

  it('shares and hold payouts do not count toward the cap', async () => {
    const t = setup();
    const b1 = t.bounty('k1'); t.bounty('k2'); t.bounty('k3');
    await t.claim([t.s('u2', 'k1')]); // u2 takes k1's full
    await t.claim([t.s('u1', 'k1')]); // u1 share
    t.f.db.exec(`insert into bounties (id, gym_id, week_start, tier, kind, slot, wall_id, reward_xp, share_xp, created_at) values ('sst:${WEEK}:BASE:h1', 'sst', ${WEEK}, 'BASE', 'hold', 'h1', 'w1', 40, 0, 1)`);
    t.f.db.exec(`insert into xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) values ('bounty:sst:${WEEK}:BASE:h1:u1', 'u1', 'sst', 40, 'bounty', 'sst:${WEEK}:BASE:h1', 1)`);
    expect(b1).toBeTruthy();
    const [r2] = await t.claim([t.s('u1', 'k2')]);
    const [r3] = await t.claim([t.s('u1', 'k3')]);
    expect([r2!.kind, r3!.kind]).toEqual(['full', 'full']);
  });

  it('a send in another band, with no bounty on the climb, or in another week pays nothing', async () => {
    const t = setup();
    t.bounty('k1', { tier: 'CORE' });
    t.bounty('k2', { week: WEEK - 7 * DAY });
    expect(await t.claim([t.s('u1', 'k1', { tier: 'BASE' })])).toEqual([]);
    expect(await t.claim([t.s('u1', 'nobounty')])).toEqual([]);
    expect(await t.claim([t.s('u1', 'k2')])).toEqual([]);
    expect(t.ledger()).toEqual([]);
  });

  it('the send effectiveAt picks the week, not now', async () => {
    const t = setup();
    const old = t.bounty('k1', { week: WEEK - 7 * DAY });
    const [r] = await t.claim([t.s('u1', 'k1', { at: WEEK - DAY })]);
    expect(r).toMatchObject({ bountyId: old, kind: 'full' });
  });

  it('a void bounty pays nothing', async () => {
    const t = setup();
    t.bounty('k1', { void: true });
    expect(await t.claim([t.s('u1', 'k1')])).toEqual([]);
  });

  it('a sealed bounty pays its stored reward and says sealed', async () => {
    const t = setup();
    const id = t.bounty('k1', { sealed: 1, reward: 150 });
    expect(await t.claim([t.s('u1', 'k1')])).toEqual([{ bountyId: id, clientId: 'c-u1-k1', kind: 'full', xp: 150, sealed: true }]);
    expect(await t.claim([t.s('u2', 'k1')])).toEqual([{ bountyId: id, clientId: 'c-u2-k1', kind: 'share', xp: 10, sealed: true }]);
  });

  it('running the same claim again pays and returns nothing more', async () => {
    const t = setup();
    t.bounty('k1');
    await t.claim([t.s('u1', 'k1')]);
    expect(await t.claim([t.s('u1', 'k1')])).toEqual([]);
    expect(t.ledger()).toHaveLength(1);
  });
});

describe('ensureBounties settle (hold bounties pay at the weekly close)', () => {
  const WEEK = Date.UTC(2026, 10, 16, 6);
  const LAST = WEEK - 7 * DAY;
  const layers = async () => [];
  const seedHolds = (extra: { void?: boolean; week?: number } = {}) => {
    const f = fixture();
    addPlayer(f.db, 'u1');
    addPlayer(f.db, 'u2');
    const wk = extra.week ?? LAST;
    f.db.exec(`insert into bounties (id, gym_id, week_start, tier, kind, slot, wall_id, reward_xp, share_xp, void_at, created_at)
      values ('sst:${wk}:BASE:h1', 'sst', ${wk}, 'BASE', 'hold', 'h1', 'w1', 40, 0, ${extra.void ? wk + 1 : 'null'}, ${wk})`);
    return f;
  };
  const ledger = (f: ReturnType<typeof fixture>) =>
    f.db.prepare(`select id, user_id, xp, kind, ref_id, created_at from xp_ledger where kind = 'bounty' order by id`).all();
  const settled = (f: ReturnType<typeof fixture>) => (f.db.prepare('select settled_at from bounties').get() as { settled_at: number | null }).settled_at;
  const payBoth = async (_w: number, _e: number, holds: Array<{ bountyId: string }>) =>
    holds.flatMap((h) => ['u1', 'u2'].map((userId) => ({ bountyId: h.bountyId, userId })));

  it('pays each returned holder 40 stamped just before the week ended, then marks the bounty settled', async () => {
    const f = seedHolds();
    const holdPay = vi.fn(payBoth);
    await ensureBounties(f.env.DB, 'sst', NOW, { layers, holdPay });
    expect(holdPay).toHaveBeenCalledWith(LAST, WEEK, [{ bountyId: `sst:${LAST}:BASE:h1`, wallId: 'w1', tier: 'BASE' }]);
    expect(ledger(f)).toEqual(['u1', 'u2'].map((u) => ({
      id: `bounty:sst:${LAST}:BASE:h1:${u}`, user_id: u, xp: 40, kind: 'bounty', ref_id: `sst:${LAST}:BASE:h1`, created_at: WEEK - 1,
    })));
    expect(settled(f)).toBe(NOW);
  });

  it('a rerun pays nothing new and keeps settled_at', async () => {
    const f = seedHolds();
    const holdPay = vi.fn(payBoth);
    await ensureBounties(f.env.DB, 'sst', NOW, { layers, holdPay });
    await ensureBounties(f.env.DB, 'sst', NOW + DAY, { layers, holdPay });
    expect(holdPay).toHaveBeenCalledTimes(1);
    expect(ledger(f)).toHaveLength(2);
    expect(settled(f)).toBe(NOW);
  });

  it('a void hold bounty pays nothing and is not asked about', async () => {
    const f = seedHolds({ void: true });
    const holdPay = vi.fn(payBoth);
    await ensureBounties(f.env.DB, 'sst', NOW, { layers, holdPay });
    expect(holdPay).not.toHaveBeenCalled();
    expect(ledger(f)).toEqual([]);
  });

  it("the current week's hold bounties are not settled before the week ends", async () => {
    const f = seedHolds({ week: WEEK });
    const holdPay = vi.fn(payBoth);
    await ensureBounties(f.env.DB, 'sst', NOW, { layers, holdPay });
    expect(holdPay).not.toHaveBeenCalled();
    expect(settled(f)).toBeNull();
  });

  it('a holdPay throw rejects and leaves the week unsettled; a later tick pays it', async () => {
    const f = seedHolds();
    await expect(ensureBounties(f.env.DB, 'sst', NOW, { layers, holdPay: async () => { throw new Error('room down'); } })).rejects.toThrow('room down');
    expect(settled(f)).toBeNull();
    expect(ledger(f)).toEqual([]);
    await ensureBounties(f.env.DB, 'sst', NOW + 1, { layers, holdPay: payBoth });
    expect(ledger(f)).toHaveLength(2);
    expect(settled(f)).toBe(NOW + 1);
  });

  it('without a holdPay, settling is skipped and the bounty stays open for the cron', async () => {
    const f = seedHolds();
    await ensureBounties(f.env.DB, 'sst', NOW, { layers });
    expect(settled(f)).toBeNull();
  });

  it('a holder-less week still settles, with nothing paid', async () => {
    const f = seedHolds();
    await ensureBounties(f.env.DB, 'sst', NOW, { layers, holdPay: async () => [] });
    expect(ledger(f)).toEqual([]);
    expect(settled(f)).toBe(NOW);
  });
});
