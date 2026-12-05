// GET /api/me/dna: the climber's DNA from their sends and tags (spec 2026-12-03 sections 1 to 4).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DnaSchema, type Dna } from '@vekt/shared';
import { DEFAULT_CONFIG } from '@vekt/engine';
import { app } from '../src/index';
import { DAY, HOUR, NOW, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
let f: Fixture;
let ip = 0;
let seq = 0;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 5 * DAY})`);
});
afterEach(() => vi.useRealTimers());

const call = (method: string, path: string, body?: unknown, cookie?: string) =>
  app.request(
    `${ORIGIN}${path}`,
    {
      method,
      headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': `10.3.0.${++ip}`, ...(cookie ? { cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    f.env,
  );

async function signIn(name: string) {
  const res = await call('POST', '/api/auth/preview', { key: 'a'.repeat(32), name });
  return res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
}

async function player(name: string) {
  const cookie = await signIn(name);
  await call('POST', '/api/me/profile', { displayName: name, birthYear: 1990 }, cookie);
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}

const climb = (id: string, grade: number | null, over: { set?: string } = {}) =>
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
    values ('${id}', '${over.set ?? 's1'}', ${++seq}, 0, 0, '${grade === null ? '?' : `V${grade}`}', ${grade ?? 'null'}, '#000', '[]', 0)`);

function send(user: string, climbId: string, over: { counts?: number; hold?: number | null; at?: number; repeat?: number; gym?: string; set?: string; wall?: string } = {}) {
  const id = `a${++seq}`;
  const at = over.at ?? NOW - HOUR;
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_repeat, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory, hold_until)
    values ('${id}', 'c${id}', '${user}', '${climbId}', '${over.set ?? 's1'}', '${over.wall ?? 'w1'}', '${over.gym ?? 'sst'}', 'vekt', ${over.repeat ?? 0}, 'CORE', ${at}, ${at}, 'verified', ${over.counts ?? 1}, ${over.hold ?? 'null'})`);
  return id;
}

const vote = (climbId: string, user: string, stylesJson: string) =>
  f.db.exec(`insert into climb_scouts (id, climb_id, user_id, ascent_id, grade_offset, styles_json, at)
    values ('cs${++seq}', '${climbId}', '${user}', (select id from ascents where user_id = '${user}' and climb_id = '${climbId}' limit 1), 0, '${stylesJson}', ${NOW})`);

const tag = (climbId: string, user: string, t: { terrain?: string; hold?: string; movement?: string }) =>
  f.db.exec(`insert into climb_tags (user_id, climb_id, terrain, hold, movement, at) values ('${user}', '${climbId}',
    ${t.terrain ? `'${t.terrain}'` : 'null'}, ${t.hold ? `'${t.hold}'` : 'null'}, ${t.movement ? `'${t.movement}'` : 'null'}, ${NOW})`);

const lock = (climbId: string, styles: string[]) =>
  f.db.exec(`update climbs set scout_locked_at = ${NOW}, consensus_styles_json = '${JSON.stringify(styles)}' where id = '${climbId}'`);

const dna = async (cookie: string) => {
  const res = await call('GET', '/api/me/dna', undefined, cookie);
  expect(res.status).toBe(200);
  return DnaSchema.parse(await res.json());
};
const skill = (d: Dna, id: string) => d.skills.find((s) => s.id === id)!;

describe('GET /api/me/dna', () => {
  it('requires a signed-in player, and a profile like /profile', async () => {
    expect((await call('GET', '/api/me/dna')).status).toBe(401);
    const cookie = await signIn('Nobody');
    const dnaRes = await call('GET', '/api/me/dna', undefined, cookie);
    const profileRes = await call('GET', '/api/me/profile', undefined, cookie);
    expect(dnaRes.status).toBe(profileRes.status);
    expect(await dnaRes.json()).toEqual(await profileRes.json());
  });

  it('counts three sends of one climb on three days as one climb', async () => {
    const a = await player('Ada');
    climb('c1', 4);
    send(a.id, 'c1', { at: NOW - 3 * DAY });
    send(a.id, 'c1', { at: NOW - 2 * DAY, repeat: 1 });
    send(a.id, 'c1', { at: NOW - DAY, repeat: 1 });
    vote('c1', a.id, '["holds-crimp"]');
    const d = await dna(a.cookie);
    expect(skill(d, 'holds-crimp').sends).toBe(1);
  });

  it('counts a non-territory send, not a held one', async () => {
    const a = await player('Ada');
    climb('v', 3); send(a.id, 'v'); // verified: sets the cap
    climb('n', 2); send(a.id, 'n', { counts: 0 }); vote('n', a.id, '["holds-jug"]');
    climb('h', 2); send(a.id, 'h', { hold: NOW + HOUR }); vote('h', a.id, '["holds-pinch"]');
    const d = await dna(a.cookie);
    expect(skill(d, 'holds-jug').sends).toBe(1);
    expect(skill(d, 'holds-pinch').sends).toBe(0);
  });

  it('caps home-logged V9s at the verified V5', async () => {
    const a = await player('Ada');
    climb('v5', 5); send(a.id, 'v5');
    for (let i = 0; i < 3; i++) { climb(`h${i}`, 9); send(a.id, `h${i}`, { counts: 0 }); vote(`h${i}`, a.id, '["terrain-roof","holds-crimp"]'); }
    const d = await dna(a.cookie);
    expect(d.cap).toBe(5);
    for (const s of d.skills) {
      expect(s.level ?? 0).toBeLessThanOrEqual(5);
      expect(s.tip ?? 0).toBeLessThanOrEqual(5);
    }
    expect(skill(d, 'holds-crimp').level).toBe(5);
    for (const l of d.links) expect(l.grade).toBeLessThanOrEqual(5);
  });

  it('is no_cap without a verified send anywhere', async () => {
    const a = await player('Ada');
    climb('h', 7); send(a.id, 'h', { counts: 0 }); vote('h', a.id, '["holds-crimp"]');
    const d = await dna(a.cookie);
    expect(d).toMatchObject({ state: 'no_cap', cap: null, skills: [], links: [] });
  });

  it('takes the cap from the hardest verified send across gyms', async () => {
    const a = await player('Ada');
    f.db.exec(`insert into gyms (id, slug, name, timezone, lat, lng, open_hours_json, config_json) values
      ('mem', 'memorial', 'Memorial', 'America/Chicago', 29.7, -95.4, '{}', '${JSON.stringify(DEFAULT_CONFIG)}')`);
    f.db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values ('m1', 'mem', 'M', '[]', '{}', 0)`);
    f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('ms', 'm1', 'turf', ${NOW - DAY})`);
    climb('s3', 3); send(a.id, 's3');
    climb('m6', 6, { set: 'ms' }); send(a.id, 'm6', { gym: 'mem', set: 'ms', wall: 'm1' });
    expect((await dna(a.cookie)).cap).toBe(6);
  });

  it('links crimp and heel hook at 4 from an own vote on a V4', async () => {
    const a = await player('Ada');
    climb('c4', 4); send(a.id, 'c4');
    vote('c4', a.id, '["holds-crimp","movement-heel-hook"]');
    const d = await dna(a.cookie);
    expect(d.links).toEqual([{ a: 'holds-crimp', b: 'movement-heel-hook', grade: 4 }]);
  });

  it('uses a locked crowd vote when there is no own vote; the own vote wins when both exist', async () => {
    const a = await player('Ada');
    climb('crowd', 3); send(a.id, 'crowd'); lock('crowd', ['holds-sloper']);
    climb('both', 3); send(a.id, 'both'); lock('both', ['holds-sloper']); vote('both', a.id, '["holds-pinch"]');
    climb('open', 3); send(a.id, 'open');
    f.db.exec(`update climbs set consensus_styles_json = '["holds-pocket"]' where id = 'open'`); // not locked: ignored
    const d = await dna(a.cookie);
    expect(skill(d, 'holds-sloper').sends).toBe(1);
    expect(skill(d, 'holds-pinch').sends).toBe(1);
    expect(skill(d, 'holds-pocket').sends).toBe(0);
  });

  it('gives a climb with malformed styles_json no tags, without an error', async () => {
    const a = await player('Ada');
    climb('bad', 3); send(a.id, 'bad'); vote('bad', a.id, 'not json');
    climb('obj', 3); send(a.id, 'obj'); vote('obj', a.id, '{"holds-crimp":1}');
    climb('bad2', 3); send(a.id, 'bad2'); lock('bad2', []);
    f.db.exec(`update climbs set consensus_styles_json = '[oops' where id = 'bad2'`);
    const d = await dna(a.cookie);
    expect(d.taggedSends).toBe(0);
    expect(d.skills.every((s) => s.sends === 0)).toBe(true);
  });

  it("maps old ids and never mixes in another player's sends", async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    climb('old', 3); send(a.id, 'old'); vote('old', a.id, '["terrain-cave","holds-gaston","movement-flagging"]');
    climb('theirs', 3); send(b.id, 'theirs'); vote('theirs', b.id, '["holds-jug"]');
    const d = await dna(a.cookie);
    expect(skill(d, 'terrain-roof').sends).toBe(1);
    expect(skill(d, 'holds-sidepull').sends).toBe(1);
    expect(skill(d, 'holds-jug').sends).toBe(0);
    expect(d.taggedSends).toBe(1);
  });

  it('answers with a body that parses as DnaSchema', async () => {
    const a = await player('Ada');
    climb('c', 2); send(a.id, 'c'); vote('c', a.id, '["terrain-slab"]');
    const res = await call('GET', '/api/me/dna', undefined, a.cookie);
    expect(DnaSchema.safeParse(await res.json()).success).toBe(true);
  });

  it('counts a tag row with no scout vote', async () => {
    const a = await player('Ada');
    climb('t', 3); send(a.id, 't'); tag('t', a.id, { terrain: 'terrain-slab', hold: 'holds-jug' });
    const d = await dna(a.cookie);
    expect(skill(d, 'terrain-slab').sends).toBe(1);
    expect(skill(d, 'holds-jug').sends).toBe(1);
    expect(d.taggedSends).toBe(1);
  });

  it("a tag row's hold beats the vote's hold; the vote's movement counts while the row's is null", async () => {
    const a = await player('Ada');
    climb('t', 3); send(a.id, 't');
    vote('t', a.id, '["holds-pinch","movement-dyno"]');
    tag('t', a.id, { hold: 'holds-crimp' });
    const d = await dna(a.cookie);
    expect(skill(d, 'holds-crimp').sends).toBe(1);
    expect(skill(d, 'holds-pinch').sends).toBe(0);
    expect(skill(d, 'movement-dyno').sends).toBe(1);
  });

  it('names the climber after ten tagged climbs', async () => {
    const a = await player('Ada');
    for (let i = 0; i < 10; i++) { climb(`n${i}`, 3); send(a.id, `n${i}`); tag(`n${i}`, a.id, { hold: 'holds-crimp' }); }
    const d = await dna(a.cookie);
    expect(d.state).toBe('named');
    expect(d.taggedSends).toBe(10);
  });

  it('ignores a tag on a climb the player only has a held send of', async () => {
    const a = await player('Ada');
    climb('v', 3); send(a.id, 'v');
    climb('h', 3); send(a.id, 'h', { hold: NOW + HOUR }); tag('h', a.id, { hold: 'holds-pinch' });
    const d = await dna(a.cookie);
    expect(skill(d, 'holds-pinch').sends).toBe(0);
  });
});
