// The sender against a fake Plastic: no network. Checks what it would send and what it refuses.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { DayInput, PlasticLookup } from './plan';
import { checkBeforeSend, proveOnlyAdded, sendWall, type Ledger, type PlasticClimb } from './send';

const read = <T>(name: string): T => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8')) as T;
const lookup = read<PlasticLookup>('./sst-lookup-2026-12-15.json');
const day = read<DayInput>('./sst-day-2026-12-15.json');

type Sent = { url: string; op?: string; query?: string; variables?: Record<string, unknown> };

/** A fake Plastic that answers like the real one and records every request. */
function fakePlastic(opts: { existingNotes?: string; dropOne?: boolean; liveSet?: string } = {}) {
  const sent: Sent[] = [];
  let nextId = 900;
  const made: PlasticClimb[] = [];
  const existing = [{ id: '5001', location: '10,10', climb_status_id: '6', grade_id: '5', circuit_id: '417', stripped: false }];
  const f = async (url: string, init?: RequestInit): Promise<Response> => {
    const json = (data: unknown) => new Response(JSON.stringify(data), { status: 200 });
    if (url.endsWith('/api/user/refresh-token')) {
      sent.push({ url });
      return json({ token: 'bearer-x' });
    }
    const body = JSON.parse(String(init!.body)) as { operationName?: string; query: string; variables?: Record<string, unknown> };
    sent.push({ url, op: body.operationName, query: body.query, variables: body.variables });
    if (body.query.includes('wallsForGym')) return json({ data: { wallsForGym: [{ id: '4494', wall_set_id: opts.liveSet ?? '71810' }] } });
    if (/wallset\(id/.test(body.query)) return json({ data: { wallset: { climbs: [...existing, ...made.filter((m) => m.wall_set_id === '71810')].map((c) => ({ id: c.id, location: c.location, climb_status_id: c.climb_status_id, grade_id: c.grade_id, circuit_id: c.circuit_id, stripped: c.stripped })) } } });
    if (body.query.includes('wallsetsForWall')) return json({ data: { wallsetsForWall: [{ id: '71810', name: 'Nov 1 Set', notes: opts.existingNotes ?? null }] } });
    if (body.operationName === 'createWallSet') {
      const dist = body.variables!.distribution as { id: string; grades: { id: string; count: number }[] }[];
      for (const c of dist) for (const g of c.grades) for (let n = 0; n < g.count; n++) {
        made.push({
          id: String(nextId++), wall_set_id: '80000', location: '', grade_id: g.id, circuit_id: c.id, circuit_custom_id: null,
          climb_status_id: '1', setter_ids: [], competition_category_ids: [], tag_ids: [], risk: 1, intensity: 1, complexity: 1,
          notes: '', gem: false, lead: false, stripped: false, date_set: '2026-12-15T12:00:00.000Z', photo_url: null, video_url: null,
          anchor: null, points: null, name: null, is_benchmark: false,
        });
      }
      if (opts.dropOne) made.pop();
      return json({ data: { createWallSet: { id: '80000', name: body.variables!.name, wall_id: body.variables!.wall_id, climbs: made } } });
    }
    if (body.operationName === 'createClimb') {
      const v = body.variables!;
      const c = {
        id: String(nextId++), wall_set_id: String(v.wall_set_id), location: '', grade_id: v.grade_id, circuit_id: v.circuit_id, circuit_custom_id: null,
        climb_status_id: '1', setter_ids: [], competition_category_ids: [], tag_ids: [], risk: 1, intensity: 1, complexity: 1,
        notes: '', gem: false, lead: false, stripped: false, date_set: '2026-12-15T12:00:00.000Z', photo_url: null, video_url: null,
        anchor: null, points: null, name: null, is_benchmark: false,
      } as PlasticClimb;
      made.push(c);
      return json({ data: { createClimb: c } });
    }
    if (body.operationName === 'updateClimb') {
      const v = body.variables!;
      return json({ data: { updateClimb: { ...made.find((m) => m.id === v.id), ...v } } });
    }
    return new Response('nope', { status: 400 });
  };
  return { f, sent };
}

const run = (fake: ReturnType<typeof fakePlastic>, ledger: Ledger = { entries: [] }, wall = '4494', confirm: string | undefined = '4494', mode: 'new-set' | 'live' = 'new-set') => {
  const logs: string[] = [];
  return {
    logs,
    ledger,
    done: sendWall({ day, lookup, ledger, wallId: wall, confirmWallId: confirm, fetch: fake.f, refreshToken: 'r', saveLedger: () => {}, log: (l) => logs.push(l), gapMs: 0, mode }),
  };
};

describe('sendWall', () => {
  it('makes one pending set, then writes only dots on the climbs it made', async () => {
    const fake = fakePlastic();
    const r = run(fake);
    const entry = await r.done;
    const writes = fake.sent.filter((s) => s.query?.trim().startsWith('mutation'));
    expect(writes.map((w) => w.op)).toEqual(['createWallSet', 'updateClimb', 'updateClimb', 'updateClimb', 'updateClimb']);
    const create = writes[0]!.variables!;
    expect(create).toMatchObject({ name: 'Dec 15 Set', wall_id: '4494', set_immediately: false, use_circuit_custom: false });
    expect(create.distribution).toEqual([
      { id: '422', grades: [{ id: '2', count: 1 }] },
      { id: '419', grades: [{ id: '13', count: 1 }] },
      { id: '418', grades: [{ id: '6', count: 1 }] },
      { id: '420', grades: [{ id: '10', count: 1 }] },
    ]);
    for (const w of writes.slice(1)) {
      // Everything echoed from the climb Plastic made, status Not set, only the dot new.
      expect(w.variables).toMatchObject({ climb_status_id: '1', setter_ids: [], tag_ids: [], stripped: false });
      expect(String(w.variables!.location)).toMatch(/^\d+(\.\d+)?,\d+(\.\d+)?$/);
    }
    expect(entry.plasticWallSetId).toBe('80000');
    expect(entry.climbs.every((c) => c.dot)).toBe(true);
    expect(r.ledger.entries).toHaveLength(1);
    // No Publish Set, no strip, no delete, nothing else.
    const names = new Set(fake.sent.flatMap((s) => [...(s.query ?? '').matchAll(/mutation\s+(\w+)/g)].map((m) => m[1])));
    expect([...names].sort()).toEqual(['createWallSet', 'updateClimb']);
  });

  it('never sends the same set twice', async () => {
    const fake = fakePlastic();
    const first = run(fake);
    await first.done;
    expect(() => checkBeforeSend({ day, lookup, ledger: first.ledger, wallId: '4494', confirmWallId: '4494' })).toThrow(/already sent/);
  });

  it('refuses without the repeated wall id, on a wall with nothing set, or with a VEKT set already in Plastic', async () => {
    await expect(run(fakePlastic(), undefined, '4494', '').done).rejects.toThrow(/must repeat/);
    await expect(run(fakePlastic(), undefined, '4493', '4493').done).rejects.toThrow(/nothing taken/);
    await expect(run(fakePlastic(), undefined, '4497', '4497').done).rejects.toThrow(/0 planned set/);
    const fake = fakePlastic({ existingNotes: 'Added by VEKT from the 2026-12-15 setting day' });
    await expect(run(fake).done).rejects.toThrow(/already has this day's VEKT set/);
    expect(fake.sent.some((s) => s.query?.trim().startsWith('mutation'))).toBe(false);
    // A VEKT set from an earlier day on the same wall does not block a later reset.
    await expect(run(fakePlastic({ existingNotes: 'Added by VEKT from the 2026-10-01 setting day' })).done).resolves.toBeTruthy();
  });

  it('refuses when Plastic moved on since the lookup was read', async () => {
    const fake = fakePlastic({ liveSet: '79999' });
    await expect(run(fake).done).rejects.toThrow(/read the lookup again/);
    expect(fake.sent.some((s) => s.query?.trim().startsWith('mutation'))).toBe(false);
  });

  it("stops before any dot when Plastic's new climbs don't match the plan", async () => {
    const fake = fakePlastic({ dropOne: true });
    const r = run(fake);
    const entry = await r.done;
    expect(fake.sent.filter((s) => s.op === 'updateClimb')).toHaveLength(0);
    expect(entry.climbs).toHaveLength(0);
    expect(r.logs.at(-1)).toMatch(/STOPPED/);
  });

  it('live mode: adds each climb into the live set with + and a dot, nothing else', async () => {
    const fake = fakePlastic();
    const r = run(fake, { entries: [] }, '4494', '4494', 'live');
    const entry = await r.done;
    const writes = fake.sent.filter((x) => x.query?.trim().startsWith('mutation'));
    expect(writes.map((w) => w.op)).toEqual(['createClimb', 'updateClimb', 'createClimb', 'updateClimb', 'createClimb', 'updateClimb', 'createClimb', 'updateClimb']);
    expect(writes.filter((w) => w.op === 'createClimb').every((w) => w.variables!.wall_set_id === '71810')).toBe(true);
    expect(entry.plasticWallSetId).toBe('71810');
    expect(entry.climbs.map((c) => c.dot)).toEqual([true, true, true, true]);
    const names = new Set(fake.sent.flatMap((x) => [...(x.query ?? '').matchAll(/mutation\s+(\w+)/g)].map((m) => m[1])));
    expect([...names].sort()).toEqual(['createClimb', 'updateClimb']);
  });

  it('live mode checks that the climbs already there are untouched', () => {
    const a = { id: '1', location: '1,1', climb_status_id: '6', grade_id: '5', circuit_id: '417', stripped: false };
    const n = { ...a, id: '9', climb_status_id: '1' };
    expect(proveOnlyAdded([a], [a, n], ['9'])).toMatch(/unchanged/);
    expect(() => proveOnlyAdded([a], [{ ...a, location: '2,2' }, n], ['9'])).toThrow(/changed or went/);
    expect(() => proveOnlyAdded([a], [n], ['9'])).toThrow(/changed or went/);
    expect(() => proveOnlyAdded([a], [a, n, { ...n, id: '10' }], ['9'])).toThrow(/not exactly ours/);
  });
});
