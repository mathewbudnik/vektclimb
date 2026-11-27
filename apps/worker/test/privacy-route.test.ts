// POST /api/me/privacy: private mode (spec C1 safety and privacy).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LeagueBoardSchema } from '@vekt/shared';
import { app } from '../src/index';
import { fixture, type Fixture } from './sets-fixture';

const THIS_MON = Date.UTC(2026, 10, 23, 6); // Mon 23 Nov 00:00 CST
const NOW = THIS_MON + 2 * 86_400_000 + 18 * 3_600_000; // Wed 12:00 CST
const ORIGIN = 'http://localhost';
let f: Fixture;
let ip = 0;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
});
afterEach(() => vi.useRealTimers());

const call = (method: string, path: string, body?: unknown, cookie?: string) =>
  app.request(
    `${ORIGIN}${path}`,
    {
      method,
      headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.9.0.${++ip}`, ...(cookie ? { cookie } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
    f.env,
  );

async function player(name: string) {
  const res = await call('POST', '/api/auth/preview', { key: 'a'.repeat(32), name });
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await call('POST', '/api/me/profile', { displayName: name, birthYear: 1990 }, cookie);
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}

describe('POST /api/me/privacy', () => {
  it('turning the name off shows A climber on the public league board', async () => {
    const me = await player('Mat');
    f.db.exec(`insert into league_members (gym_id, week_start, user_id, floor, group_no) values ('sst', ${THIS_MON}, '${me.id}', 0, 0)`);
    f.db.exec(`insert into xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) values ('x1', '${me.id}', 'sst', 10, 'send', 'r1', ${NOW - 3_600_000})`);
    const names = async () => LeagueBoardSchema.parse(await (await call('GET', '/api/gyms/sst/league')).json()).rows.map((r) => r.displayName);
    expect(await names()).toEqual(['Mat']);

    const res = await call('POST', '/api/me/privacy', { showName: false }, me.cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(await names()).toEqual(['A climber']);

    expect((await call('POST', '/api/me/privacy', { showName: true }, me.cookie)).status).toBe(200);
    expect(await names()).toEqual(['Mat']);
  });

  it('GET /api/me reports showName', async () => {
    const me = await player('Mat');
    const get = async () => ((await (await call('GET', '/api/me', undefined, me.cookie)).json()) as { showName: boolean }).showName;
    expect(await get()).toBe(true);
    await call('POST', '/api/me/privacy', { showName: false }, me.cookie);
    expect(await get()).toBe(false);
  });

  it('400 on a non-boolean showName', async () => {
    const me = await player('Mat');
    for (const body of [{ showName: 'no' }, {}, { showName: 0 }]) {
      expect((await call('POST', '/api/me/privacy', body, me.cookie)).status).toBe(400);
    }
  });

  it('401 when signed out', async () => {
    expect((await call('POST', '/api/me/privacy', { showName: false })).status).toBe(401);
  });
});
