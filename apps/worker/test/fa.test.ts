// POST /api/fa-name and GET /api/recap (spec §5.6, §5.7).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../src/index';
import { renderRecapCard } from '../src/recap/card';
import { HOUR, NOW, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
let f: Fixture;
let ip = 0;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'fresh', ${NOW - 5 * HOUR})`);
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, is_feature) values
    ('feat', 's1', 0, 0, 0, 'V4', 4, '#000', 1), ('plain', 's1', 1, 0, 0, 'V3', 3, '#000', 0)`);
});
afterEach(() => vi.useRealTimers());

const call = (method: string, path: string, body?: unknown, cookie?: string) =>
  f.env &&
  app.request(
    `${ORIGIN}${path}`,
    {
      method,
      headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': `10.1.0.${++ip}`, ...(cookie ? { cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    f.env,
  );

async function player(name: string) {
  const res = await call('POST', '/api/auth/preview', { key: 'a'.repeat(32), name });
  const cookie = res!.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await call('POST', '/api/me/profile', { displayName: name, birthYear: 1990 }, cookie);
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}

let seq = 0;
function send(user: string, climb: string, at: number, over: { source?: string; counts?: number } = {}) {
  const id = `x${++seq}`;
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
    values ('${id}', 'c${id}', '${user}', '${climb}', 's1', 'w1', 'sst', '${over.source ?? 'vekt'}', 'CORE', ${at}, ${at}, 'verified', ${over.counts ?? 1})`);
}

describe('POST /api/fa-name', () => {
  it('lets the FA holder name the Feature; stored on the climb', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    send(b.id, 'feat', NOW - 3 * HOUR, { source: 'kaya' }); // Kaya can't win FA
    send(a.id, 'feat', NOW - 2 * HOUR);
    send(b.id, 'feat', NOW - HOUR);
    const res = await call('POST', '/api/fa-name', { climbId: 'feat', name: '  Sunday Drive ' }, a.cookie);
    expect(res!.status).toBe(200);
    expect(f.db.prepare('select fa_user_id, fa_name, fa_at from climbs where id = ?').get('feat')).toEqual({
      fa_user_id: a.id, fa_name: 'Sunday Drive', fa_at: NOW - 2 * HOUR,
    });
  });

  it('is 403 for anyone but the holder, and for a climb nobody has sent', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    send(a.id, 'feat', NOW - 2 * HOUR);
    send(b.id, 'feat', NOW - HOUR);
    expect((await call('POST', '/api/fa-name', { climbId: 'feat', name: 'Mine now' }, b.cookie))!.status).toBe(403);
    const c = await player('Cy');
    expect((await call('POST', '/api/fa-name', { climbId: 'feat', name: 'Third wheel' }, c.cookie))!.status).toBe(403);
  });

  it('is 403 for a non-Feature climb and 404 once the set is archived', async () => {
    const a = await player('Ada');
    send(a.id, 'plain', NOW - HOUR);
    send(a.id, 'feat', NOW - HOUR);
    expect((await call('POST', '/api/fa-name', { climbId: 'plain', name: 'Nope nope' }, a.cookie))!.status).toBe(403);
    f.db.exec("update sets set status = 'archived', ended_at = 1");
    expect((await call('POST', '/api/fa-name', { climbId: 'feat', name: 'Too late' }, a.cookie))!.status).toBe(404);
  });

  it('is 400 for a filtered word, without saying which, and for bad lengths', async () => {
    const a = await player('Ada');
    send(a.id, 'feat', NOW - HOUR);
    const bad = await call('POST', '/api/fa-name', { climbId: 'feat', name: 'Total shit' }, a.cookie);
    expect(bad!.status).toBe(400);
    const text = await bad!.text();
    expect(text).not.toMatch(/shit/i);
    expect(JSON.parse(text)).toEqual({ error: 'name_not_allowed' });
    expect((await call('POST', '/api/fa-name', { climbId: 'feat', name: 'ab' }, a.cookie))!.status).toBe(400);
    expect((await call('POST', '/api/fa-name', { climbId: 'feat', name: 'x'.repeat(25) }, a.cookie))!.status).toBe(400);
    expect(f.db.prepare('select fa_name from climbs where id = ?').get('feat')).toEqual({ fa_name: null });
  });

  it('refuses the reserved names A climber and A crew, as a filtered word', async () => {
    const a = await player('Ada');
    send(a.id, 'feat', NOW - HOUR);
    for (const name of ['A climber', 'A_CREW']) {
      const res = await call('POST', '/api/fa-name', { climbId: 'feat', name }, a.cookie);
      expect(res!.status).toBe(400);
      expect(await res!.json()).toEqual({ error: 'name_not_allowed' });
    }
    expect(f.db.prepare('select fa_name from climbs where id = ?').get('feat')).toEqual({ fa_name: null });
  });

  it('is 401 without a session', async () => {
    expect((await call('POST', '/api/fa-name', { climbId: 'feat', name: 'Anon Anon' }))!.status).toBe(401);
  });
});

describe('recap card and route', () => {
  const data = { user: 'Ada', wall: 'The Arch', tier: 'CORE' as const, heldPct: 0.78, xp: 260, champion: true, setStart: NOW - 20 * 86_400_000, setEnd: NOW };

  it('renders a 1080x1920 SVG with the wall name, under 200 KB, escaping markup', () => {
    const svg = renderRecapCard(data);
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('viewBox="0 0 1080 1920"');
    expect(svg).toContain('THE ARCH');
    expect(svg.length).toBeLessThan(200 * 1024);
    const evil = renderRecapCard({ ...data, wall: '<script>x</script> & "q"', user: '<b>' });
    expect(evil).not.toContain('<script>');
    expect(evil).not.toContain('<b>');
  });

  it('GET /api/recap/:setId returns only the current player\'s card; 404 otherwise', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    f.kv.set(`recap/s1/${a.id}.svg`, '<svg>mine</svg>');
    const res = await call('GET', '/api/recap/s1', undefined, a.cookie);
    expect(res!.status).toBe(200);
    expect(res!.headers.get('content-type')).toContain('image/svg+xml');
    expect(res!.headers.get('cache-control')).toContain('private');
    expect(await res!.text()).toBe('<svg>mine</svg>');
    expect((await call('GET', '/api/recap/s1', undefined, b.cookie))!.status).toBe(404);
    expect((await call('GET', '/api/recap/s1'))!.status).toBe(401);
  });

  it('GET /api/recap lists the banked sets of the current player', async () => {
    const a = await player('Ada');
    f.db.exec(`update sets set status = 'archived', ended_at = ${NOW}`);
    f.db.exec(`insert into banners (id, user_id, set_id, tier, is_champion, created_at) values ('b1', '${a.id}', 's1', 'CORE', 1, ${NOW})`);
    const res = await call('GET', '/api/recap', undefined, a.cookie);
    expect(await res!.json()).toEqual({ recaps: [{ setId: 's1', wallId: 'w1', endedAt: NOW }] });
  });
});
