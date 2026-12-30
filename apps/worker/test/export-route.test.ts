// GET /api/me/export: the player's own data as a JSON download (plan your-data).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../src/index';
import { fixture, type Fixture } from './sets-fixture';

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 10, 26, 18);
const ORIGIN = 'http://localhost';
let f: Fixture;
let ip = 0;
let seq = 0;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 30 * HOUR})`);
});
afterEach(() => vi.useRealTimers());

const call = (cookie?: string) =>
  app.request(`${ORIGIN}/api/me/export`, { headers: { origin: ORIGIN, 'cf-connecting-ip': `10.7.0.${++ip}`, ...(cookie ? { cookie } : {}) } }, f.env);

async function player(name: string) {
  const res = await app.request(`${ORIGIN}/api/auth/preview`, {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.7.1.${++ip}` },
    body: JSON.stringify({ key: 'a'.repeat(32), name }),
  }, f.env);
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await app.request(`${ORIGIN}/api/me/profile`, {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', cookie, 'cf-connecting-ip': `10.7.2.${++ip}` },
    body: JSON.stringify({ displayName: name, birthYear: 1990 }),
  }, f.env);
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}

const send = (user: string, xp: number) => {
  const n = ++seq;
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
    values ('c${n}', 's1', ${n}, 0, 0, 'V4', 4, '#7f0f7e', '[]', 0)`);
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
    values ('a${n}', 'ca${n}', '${user}', 'c${n}', 's1', 'w1', 'sst', 'vekt', 0, 'CORE', ${NOW - HOUR}, ${NOW - HOUR}, 'verified', 1)`);
  f.db.exec(`insert into xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) values ('x${n}', '${user}', 'sst', ${xp}, 'send', 'a${n}', ${NOW - HOUR})`);
  return `a${n}`;
};

describe('export route', () => {
  it('signed out gets 401', async () => {
    expect((await call()).status).toBe(401);
  });

  it('has your ascents and xp, as a dated download', async () => {
    const me = await player('Mat');
    const id = send(me.id, 30);
    const res = await call(me.cookie);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="vekt-export-2026-11-26.json"');
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    const body = (await res.json()) as { player: { displayName: string; birthYear: number }; ascents: { id: string; gradeLabel: string; wall: string }[]; xp: { xp: number }[] };
    expect(body.player).toMatchObject({ displayName: 'Mat', birthYear: 1990 });
    expect(body.ascents.map((a) => a.id)).toEqual([id]);
    expect(body.ascents[0]?.gradeLabel).toBe('V4');
    expect(body.xp.map((x) => x.xp)).toEqual([30]);
  });

  it('is limited to ten downloads an hour, shared with the CSV export', async () => {
    const me = await player('Mat');
    for (let i = 0; i < 9; i++) expect((await call(me.cookie)).status).toBe(200);
    const csv = await app.request(`${ORIGIN}/api/me/export/ascents.csv`, { headers: { origin: ORIGIN, 'cf-connecting-ip': `10.7.3.${++ip}`, cookie: me.cookie } }, f.env);
    expect(csv.status).toBe(200);
    const res = await call(me.cookie);
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'rate_limited' });
    vi.setSystemTime(NOW + HOUR + 1);
    expect((await call(me.cookie)).status).toBe(200);
  });

  it('has the private account switch', async () => {
    const me = await player('Mat');
    const get = async () => ((await (await call(me.cookie)).json()) as { player: { privateAccount: boolean } }).player.privateAccount;
    expect(await get()).toBe(false);
    f.db.exec(`update players set private_account = 1 where id = '${me.id}'`);
    expect(await get()).toBe(true);
  });

  it('has your visits as gym, day and first and last seen, and no coordinates', async () => {
    const me = await player('Mat');
    const other = await player('Zed');
    f.db.exec(`insert into visits (user_id, gym_id, local_day, first_seen, last_seen) values
      ('${me.id}', 'sst', '2026-11-25', ${NOW - 30 * HOUR}, ${NOW - 28 * HOUR}),
      ('${other.id}', 'sst', '2026-11-25', ${NOW - 30 * HOUR}, ${NOW - 28 * HOUR})`);
    const body = (await (await call(me.cookie)).json()) as { visits: unknown[] };
    expect(body.visits).toEqual([{ gym: 'sst', localDay: '2026-11-25', firstSeen: NOW - 30 * HOUR, lastSeen: NOW - 28 * HOUR }]);
  });

  it('has your tries and projects, and not anyone else\'s', async () => {
    const me = await player('Mat');
    const other = await player('Zed');
    f.db.exec(`insert into climb_tries (user_id, climb_id, gym_id, day, tries, updated_at) values
      ('${me.id}', 'c1', 'sst', '2026-11-25', 4, ${NOW - HOUR}), ('${other.id}', 'c1', 'sst', '2026-11-25', 9, ${NOW - HOUR})`);
    f.db.exec(`insert into projects (user_id, climb_id, created_at) values ('${me.id}', 'c1', ${NOW - HOUR}), ('${other.id}', 'c1', ${NOW - HOUR})`);
    const body = (await (await call(me.cookie)).json()) as { tries: unknown[]; projects: unknown[] };
    expect(body.tries).toEqual([{ climbId: 'c1', gymId: 'sst', day: '2026-11-25', tries: 4, updatedAt: NOW - HOUR }]);
    expect(body.projects).toEqual([{ climbId: 'c1', createdAt: NOW - HOUR }]);
  });

  it('has your ratings, and not anyone else\'s', async () => {
    const me = await player('Mat');
    const other = await player('Zed');
    f.db.exec(`insert into climb_ratings (user_id, climb_id, stars, grade_vote, created_at, updated_at) values
      ('${me.id}', 'c1', 4, null, ${NOW - 2 * HOUR}, ${NOW - HOUR}), ('${other.id}', 'c1', 1, -1, ${NOW - HOUR}, ${NOW - HOUR})`);
    const body = (await (await call(me.cookie)).json()) as { ratings: unknown[] };
    expect(body.ratings).toEqual([{ climbId: 'c1', stars: 4, gradeVote: null, createdAt: NOW - 2 * HOUR, updatedAt: NOW - HOUR }]);
    expect(JSON.stringify(body)).not.toContain(other.id);
  });

  it('has your climb comments (deleted ones without a body), and not anyone else\'s', async () => {
    const me = await player('Mat');
    const other = await player('Zed');
    const climbId = send(me.id, 30).replace('a', 'c'); // send makes its own climb
    f.db.exec(`insert into climb_comments (id, climb_id, author_id, parent_id, body, created_at, deleted_at) values
      ('k1', '${climbId}', '${me.id}', null, 'my beta', ${NOW - 3 * HOUR}, null),
      ('k2', '${climbId}', '${me.id}', null, '', ${NOW - 2 * HOUR}, ${NOW - HOUR}),
      ('k3', '${climbId}', '${other.id}', null, 'their beta', ${NOW - HOUR}, null)`);
    const text = await (await call(me.cookie)).text();
    const body = JSON.parse(text) as { climbComments: unknown[] };
    expect(body.climbComments).toEqual([
      { id: 'k1', climbId, body: 'my beta', createdAt: NOW - 3 * HOUR, deletedAt: null },
      { id: 'k2', climbId, body: '', createdAt: NOW - 2 * HOUR, deletedAt: NOW - HOUR },
    ]);
    expect(text).not.toContain('their beta');
  });

  it('has the gyms you follow, without any user id', async () => {
    const me = await player('Mat');
    const other = await player('Zed');
    f.db.exec(`insert into gym_follows (user_id, gym_slug, created_at) values
      ('${me.id}', 'memorial', ${NOW - 2 * HOUR}), ('${me.id}', 'sst', ${NOW - 3 * HOUR}), ('${other.id}', 'sst', ${NOW - HOUR})`);
    const text = await (await call(me.cookie)).text();
    const body = JSON.parse(text) as { gymFollows: unknown[] };
    expect(body.gymFollows).toEqual([
      { gymSlug: 'sst', createdAt: NOW - 3 * HOUR },
      { gymSlug: 'memorial', createdAt: NOW - 2 * HOUR },
    ]);
  });

  it('has your live gym posts, not deleted ones or anyone else\'s', async () => {
    const me = await player('Mat');
    const other = await player('Zed');
    f.db.exec(`insert into gym_posts (id, gym_id, author_id, staff_id, body, created_at, deleted_at) values
      ('g1', 'sst', '${me.id}', null, 'Hours: 6-10', ${NOW - 3 * HOUR}, null),
      ('g2', 'sst', '${me.id}', null, '', ${NOW - 2 * HOUR}, ${NOW - HOUR}),
      ('g3', 'sst', '${other.id}', null, 'their notice', ${NOW - HOUR}, null)`);
    const text = await (await call(me.cookie)).text();
    const body = JSON.parse(text) as { gymPosts: unknown[] };
    expect(body.gymPosts).toEqual([{ id: 'g1', gymSlug: 'sst', body: 'Hours: 6-10', createdAt: NOW - 3 * HOUR }]);
    expect(text).not.toContain('their notice');
  });

  it('has your live lists with their climbs in added order, not deleted or anyone else\'s', async () => {
    const me = await player('Mat');
    const other = await player('Zed');
    f.db.exec(`insert into lists (id, owner_id, name, is_public, created_at, updated_at, deleted_at) values
      ('l1', '${me.id}', 'Warm up', 0, ${NOW - 3 * HOUR}, ${NOW - 2 * HOUR}, null),
      ('l2', '${me.id}', 'Trip', 1, ${NOW - 2 * HOUR}, ${NOW - HOUR}, null),
      ('l3', '${me.id}', '', 0, ${NOW - HOUR}, ${NOW - HOUR}, ${NOW - HOUR}),
      ('l4', '${other.id}', 'Theirs', 1, ${NOW - HOUR}, ${NOW - HOUR}, null)`);
    f.db.exec(`insert into list_items (list_id, climb_id, added_at) values
      ('l1', 'cB', ${NOW - 2 * HOUR}), ('l1', 'cA', ${NOW - 3 * HOUR}), ('l2', 'cA', ${NOW - HOUR}), ('l3', 'cA', ${NOW}), ('l4', 'cZ', ${NOW})`);
    const text = await (await call(me.cookie)).text();
    const body = JSON.parse(text) as { lists: unknown[] };
    expect(body.lists).toEqual([
      { id: 'l1', name: 'Warm up', public: false, createdAt: NOW - 3 * HOUR, updatedAt: NOW - 2 * HOUR, climbs: [{ climbId: 'cA', addedAt: NOW - 3 * HOUR }, { climbId: 'cB', addedAt: NOW - 2 * HOUR }] },
      { id: 'l2', name: 'Trip', public: true, createdAt: NOW - 2 * HOUR, updatedAt: NOW - HOUR, climbs: [{ climbId: 'cA', addedAt: NOW - HOUR }] },
    ]);
    expect(text).not.toContain('Theirs');
  });

  it('has all ten notification switches', async () => {
    const me = await player('Mat');
    f.db.exec(`update players set push_comment = 0, push_friend_grade = 0, push_crew_send = 1 where id = '${me.id}'`);
    const body = (await (await call(me.cookie)).json()) as { notifications: unknown };
    expect(body.notifications).toEqual({
      wallTaken: true, newSet: true, league: true, crewSend: true, quiet: true, comment: false, reply: true, respect: true, follow: true, friendGrade: false,
    });
  });

  it('has your weekly goals, and not anyone else\'s', async () => {
    const me = await player('Mat');
    const other = await player('Zed');
    f.db.exec(`insert into weekly_goals (user_id, week_start, sessions, updated_at) values
      ('${me.id}', '2026-11-23', 3, ${NOW - HOUR}), ('${me.id}', '2026-11-30', null, ${NOW - HOUR}), ('${other.id}', '2026-11-23', 5, ${NOW - HOUR})`);
    const body = (await (await call(me.cookie)).json()) as { weeklyGoals: unknown[] };
    expect(body.weeklyGoals).toEqual([
      { weekStart: '2026-11-23', sessions: 3, updatedAt: NOW - HOUR },
      { weekStart: '2026-11-30', sessions: null, updatedAt: NOW - HOUR },
    ]);
  });

  it('has your paused weeks, and not anyone else\'s', async () => {
    const me = await player('Mat');
    const other = await player('Zed');
    f.db.exec(`insert into streak_pauses (user_id, week_start, created_at) values
      ('${me.id}', '2026-11-30', ${NOW - HOUR}), ('${me.id}', '2026-11-23', ${NOW - HOUR}), ('${other.id}', '2026-11-16', ${NOW - HOUR})`);
    const body = (await (await call(me.cookie)).json()) as { streakPauses: unknown[] };
    expect(body.streakPauses).toEqual([
      { weekStart: '2026-11-23', createdAt: NOW - HOUR },
      { weekStart: '2026-11-30', createdAt: NOW - HOUR },
    ]);
  });

  it('has when you followed (no ids) and your private sessions, not who follows you', async () => {
    const me = await player('Mat');
    const other = await player('Zed');
    f.db.exec(`insert into follows (follower_id, followee_id, created_at) values
      ('${me.id}', '${other.id}', ${NOW - HOUR}), ('${other.id}', '${me.id}', ${NOW - HOUR})`);
    f.db.exec(`insert into session_privacy (user_id, gym_slug, day, private, updated_at) values
      ('${me.id}', 'sst', '2026-11-25', 1, ${NOW - HOUR}), ('${other.id}', 'sst', '2026-11-25', 1, ${NOW - HOUR})`);
    const body = (await (await call(me.cookie)).json()) as { follows: unknown[]; sessionPrivacy: unknown[] };
    expect(body.follows).toEqual([{ createdAt: NOW - HOUR }]);
    expect(JSON.stringify(body)).not.toContain(other.id);
    expect(body.sessionPrivacy).toEqual([{ gymSlug: 'sst', day: '2026-11-25', private: 1, updatedAt: NOW - HOUR }]);
  });

  it("has your session comments and feed reactions without the other player's id", async () => {
    const me = await player('Mat');
    const other = await player('Zed');
    f.db.exec(`insert into session_comments (id, owner_id, gym_slug, day, author_id, body, created_at)
      values ('k1', '${other.id}', 'sst', '2026-11-25', '${me.id}', 'nice', ${NOW - HOUR})`);
    f.db.exec(`insert into reactions (id, user_id, target_type, target_id, kind, created_at) values
      ('r1', '${me.id}', 'session', '${other.id}:sst:2026-11-25', 'SEND', ${NOW - 2 * HOUR}),
      ('r2', '${me.id}', 'milestone', '${other.id}:grade:5', 'RESPECT', ${NOW - HOUR})`);
    const text = await (await call(me.cookie)).text();
    expect(text).not.toContain(other.id);
    const body = JSON.parse(text) as { comments: unknown[]; reactions: { targetId: string }[] };
    expect(body.comments).toEqual([{ id: 'k1', gymSlug: 'sst', day: '2026-11-25', body: 'nice', createdAt: NOW - HOUR }]);
    expect(body.reactions.map((r) => r.targetId)).toEqual(['sst:2026-11-25', 'grade:5']);
  });

  it("leaves out another player's rows, and has no email", async () => {
    const me = await player('Mat');
    const other = await player('Zed');
    send(me.id, 30);
    send(other.id, 99);
    const text = await (await call(me.cookie)).text();
    const body = JSON.parse(text) as { ascents: unknown[]; xp: { xp: number }[] };
    expect(body.ascents).toHaveLength(1);
    expect(body.xp.map((x) => x.xp)).toEqual([30]);
    expect(text).not.toContain(other.id);
    expect(text).not.toContain('Zed');
    expect(text).not.toMatch(/@/);
  });

  it('lists own clips without urls or ids, and not anyone else\'s', async () => {
    const me = await player('Mat');
    const other = await player('Zed');
    send(me.id, 30); // makes a V4 climb with #7f0f7e
    const climbId = `c${seq}`;
    f.db.exec(`insert into beta_clips (id, user_id, climb_id, gym_id, kind, duration_ms, bytes, content_type, has_poster, created_at) values
      ('k1', '${me.id}', '${climbId}', 'sst', 'send', 12000, 345, 'video/mp4', 1, ${NOW - HOUR}), ('k2', '${other.id}', '${climbId}', 'sst', 'try', 1, 1, 'video/mp4', 0, ${NOW})`);
    const text = await (await call(me.cookie)).text();
    const body = JSON.parse(text) as { betaClips: unknown[] };
    expect(body.betaClips).toEqual([
      { climbId, gradeLabel: 'V4', holdColor: '#7f0f7e', wall: 'The Arch', kind: 'send', durationMs: 12000, bytes: 345, createdAt: NOW - HOUR },
    ]);
    expect(text).not.toContain('k1');
    expect(text).not.toContain(other.id);
  });

  it('has height, reach, invite and list-hidden times on the player: nulls for a fresh one, values once set', async () => {
    const me = await player('Mat');
    const get = async () => ((await (await call(me.cookie)).json()) as { player: Record<string, unknown> }).player;
    expect(await get()).toMatchObject({ heightCm: null, reachCm: null, invitedAt: null, checklistHiddenAt: null });
    f.db.exec(`update players set height_cm = 187, reach_cm = 239, invited_at = ${NOW - HOUR}, checklist_hidden_at = ${NOW} where id = '${me.id}'`);
    expect(await get()).toMatchObject({ heightCm: 187, reachCm: 239, invitedAt: NOW - HOUR, checklistHiddenAt: NOW });
  });

  it('has your missing-climb reports only, with the exact keys', async () => {
    const me = await player('Mat');
    const other = await player('Zed');
    f.db.exec(`insert into reports (id, reporter_id, target_type, target_id, reason, note, created_at) values
      ('m1', '${me.id}', 'missing_climb', 'w1', 'missing_climb', 'Orange V4', ${NOW - HOUR}), ('m2', '${me.id}', 'missing_climb', 'w2', 'missing_climb', null, ${NOW}),
      ('m3', '${other.id}', 'missing_climb', 'w1', 'missing_climb', 'theirs', ${NOW})`);
    const text = await (await call(me.cookie)).text();
    const body = JSON.parse(text) as { missingClimbReports: unknown[] };
    expect(body.missingClimbReports).toEqual([
      { gymSlug: 'sst', wall: 'The Arch', note: 'Orange V4', createdAt: NOW - HOUR },
      { gymSlug: 'sst', wall: 'Cave', note: null, createdAt: NOW },
    ]);
    expect(text).not.toContain('theirs');
    expect(text).not.toContain(other.id);
  });

  it('has your imported climbs and imports, without user id, row key or import id', async () => {
    const me = await player('Mat');
    const other = await player('Zed');
    f.db.exec(`insert into logbook_imports (id, user_id, created_at, rows_added) values ('li1', '${me.id}', ${NOW - HOUR}, 1), ('li2', '${other.id}', ${NOW}, 1)`);
    f.db.exec(`insert into imported_sends (id, import_id, user_id, day, at, grade_label, grade_numeric, flash, stars, note, row_key, created_at) values
      ('is1', 'li1', '${me.id}', '2024-03-15', 1, 'V4', 4, 1, 4, 'Crimpy arete', 'key-mine', ${NOW - HOUR}),
      ('is2', 'li2', '${other.id}', '2024-03-16', 1, 'V9', 9, 0, null, 'theirs', 'key-theirs', ${NOW})`);
    const text = await (await call(me.cookie)).text();
    const body = JSON.parse(text) as { importedSends: Record<string, unknown>[]; logbookImports: Record<string, unknown>[] };
    expect(body.importedSends).toEqual([
      { id: 'is1', day: '2024-03-15', at: 1, gradeLabel: 'V4', gradeNumeric: 4, flash: 1, stars: 4, note: 'Crimpy arete', createdAt: NOW - HOUR },
    ]);
    expect(body.logbookImports).toEqual([{ id: 'li1', createdAt: NOW - HOUR, rowsAdded: 1, rowsSkipped: 0, removedAt: null }]);
    for (const leak of ['key-mine', 'key-theirs', 'theirs', 'li2']) expect(text).not.toContain(leak);
  });
  it('has the spray problems you set, deleted ones too, with hold ids and roles and nothing of anyone else (S3)', async () => {
    const me = await player('Mat');
    const other = await player('Zed');
    f.db.exec(`insert into spray_walls (id, gym_id, name, angle_deg, status, current_photo_id, created_at, updated_at, published_at) values ('sw1', 'sst', 'Spray A', 40, 'published', 'sp1', 1, 1, 1)`);
    f.db.exec(`insert into spray_wall_photos (id, wall_id, gym_id, version, blob_key, content_type, bytes, width, height, created_at, published_at) values ('sp1', 'sw1', 'sst', 1, 'k', 'image/jpeg', 1, 2048, 1536, 1, 1)`);
    f.db.exec(`insert into spray_holds (id, photo_id, wall_id, points, created_at, updated_at) values ('sh1', 'sp1', 'sw1', '[[0.1,0.1],[0.2,0.1],[0.2,0.2]]', 1, 1), ('sh2', 'sp1', 'sw1', '[[0.5,0.5],[0.6,0.5],[0.6,0.6]]', 1, 1)`);
    const row = (id: string, owner: string, o: { status?: string; deletedAt?: number | null; hiddenAt?: number | null; at: number }) => {
      f.db.exec(`insert into spray_problems (id, wall_id, gym_id, photo_id, setter_id, name, grade, foot_rule, foot_rule_text, description, tags, status, created_at, updated_at, published_at, deleted_at, hidden_at)
        values ('${id}', 'sw1', 'sst', 'sp1', '${owner}', 'Line ${id}', 3, ${id === 'k3' ? "'custom', 'Smears only'" : "'marked', null"}, ${id === 'k1' ? "'Slopey'" : 'null'}, '["terrain-slab"]',
        '${o.status ?? 'published'}', ${o.at}, ${o.at + 1}, ${o.status === 'draft' ? 'null' : o.at}, ${o.deletedAt ?? 'null'}, ${o.hiddenAt ?? 'null'})`);
      f.db.exec(`insert into spray_problem_holds (problem_id, hold_id, role) values ('${id}', 'sh1', 'start'), ('${id}', 'sh2', 'finish')`);
    };
    row('k1', me.id, { at: 10 });
    row('k2', me.id, { at: 20, status: 'draft' });
    row('k3', me.id, { at: 30, deletedAt: 40, hiddenAt: 35 });
    row('k4', other.id, { at: 50 });
    f.db.exec("update spray_problem_holds set seq = 2 where problem_id = 'k1' and hold_id = 'sh2'");
    const text = await (await call(me.cookie)).text();
    const body = JSON.parse(text) as { sprayProblems: Record<string, unknown>[] };
    expect(body.sprayProblems.map((p) => p.id)).toEqual(['k1', 'k2', 'k3']);
    expect(body.sprayProblems[0]).toEqual({
      id: 'k1', gymSlug: 'sst', wall: 'Spray A', name: 'Line k1', grade: 3, footRule: { key: 'marked', text: null }, description: 'Slopey', tags: ['terrain-slab'],
      status: 'published', createdAt: 10, publishedAt: 10, updatedAt: 11, deletedAt: null, hidden: false,
      holds: [{ holdId: 'sh1', role: 'start' }, { holdId: 'sh2', role: 'finish', n: 2 }],
    });
    expect(body.sprayProblems[1]).toMatchObject({ status: 'draft', publishedAt: null });
    expect(body.sprayProblems[2]).toMatchObject({ deletedAt: 40, hidden: true, footRule: { key: 'custom', text: 'Smears only' } });
    expect(text).not.toContain(other.id);
    expect(text).not.toContain('k4');
    expect(text).not.toContain('0.1,0.1'); // no outlines: they are the gym's data
  });

  it('has your spray logs (undone ones with voidedAt), likes, votes and comments, and nothing of anyone else (S5)', async () => {
    const me = await player('Mat');
    const other = await player('Zed');
    f.db.exec(`insert into spray_walls (id, gym_id, name, angle_deg, status, current_photo_id, created_at, updated_at, published_at) values ('sw1', 'sst', 'Spray A', 40, 'published', 'sp1', 1, 1, 1)`);
    f.db.exec(`insert into spray_wall_photos (id, wall_id, gym_id, version, blob_key, content_type, bytes, width, height, created_at, published_at) values ('sp1', 'sw1', 'sst', 1, 'k', 'image/jpeg', 1, 2048, 1536, 1, 1)`);
    f.db.exec(`insert into spray_problems (id, wall_id, gym_id, photo_id, setter_id, name, grade, foot_rule, status, created_at, updated_at, published_at)
      values ('pr', 'sw1', 'sst', 'sp1', '${other.id}', 'Line', 3, 'marked', 'published', 1, 1, 1)`);
    const log = (id: string, user: string, result: string, at: number, voided: number | null, note: string | null) =>
      f.db.exec(`insert into spray_logs (id, client_id, user_id, problem_id, wall_id, gym_id, result, tries, day, at, logged_at, note, updated_at, voided_at)
        values ('${id}', 'c-${id}', '${user}', 'pr', 'sw1', 'sst', '${result}', null, '2026-11-01', ${at}, ${at + 1}, ${note ? `'${note}'` : 'null'}, 1, ${voided})`);
    log('l1', me.id, 'send', 10, null, 'mine');
    log('l2', me.id, 'attempt', 20, 30, null);
    log('l3', other.id, 'send', 40, null, 'secret');
    f.db.exec(`insert into spray_likes (user_id, problem_id, created_at) values ('${me.id}', 'pr', 5), ('${other.id}', 'pr', 6)`);
    f.db.exec(`insert into spray_votes (user_id, problem_id, grade, created_at, updated_at) values ('${me.id}', 'pr', 4, 7, 8), ('${other.id}', 'pr', 9, 1, 1)`);
    f.db.exec(`insert into spray_comments (id, problem_id, author_id, body, created_at, edited_at, deleted_at) values
      ('c1', 'pr', '${me.id}', 'mine', 1, 2, null), ('c2', 'pr', '${me.id}', '', 3, null, 4), ('c3', 'pr', '${other.id}', 'theirs', 5, null, null)`);
    const text = await (await call(me.cookie)).text();
    const body = JSON.parse(text) as Record<string, unknown[]>;
    expect(body.sprayLogs).toEqual([
      { id: 'l1', problemId: 'pr', result: 'send', tries: null, day: '2026-11-01', at: 10, loggedAt: 11, note: 'mine', voidedAt: null },
      { id: 'l2', problemId: 'pr', result: 'attempt', tries: null, day: '2026-11-01', at: 20, loggedAt: 21, note: null, voidedAt: 30 },
    ]);
    expect(body.sprayLikes).toEqual([{ problemId: 'pr', createdAt: 5 }]);
    expect(body.sprayVotes).toEqual([{ problemId: 'pr', grade: 4, createdAt: 7, updatedAt: 8 }]);
    expect(body.sprayComments).toEqual([{ id: 'c1', problemId: 'pr', body: 'mine', createdAt: 1, editedAt: 2 }]);
    for (const leak of ['secret', 'theirs', other.id]) expect(text).not.toContain(leak);
  });

  it('exports 200 spray problems with their own holds only (S3)', async () => {
    const me = await player('Mat');
    f.db.exec(`insert into spray_walls (id, gym_id, name, angle_deg, status, current_photo_id, created_at, updated_at, published_at) values ('sw1', 'sst', 'Spray A', 40, 'published', 'sp1', 1, 1, 1)`);
    f.db.exec(`insert into spray_wall_photos (id, wall_id, gym_id, version, blob_key, content_type, bytes, width, height, created_at, published_at) values ('sp1', 'sw1', 'sst', 1, 'k', 'image/jpeg', 1, 2048, 1536, 1, 1)`);
    for (let i = 0; i < 200; i++) {
      f.db.exec(`insert into spray_problems (id, wall_id, gym_id, photo_id, setter_id, name, foot_rule, status, created_at, updated_at) values ('p${i}', 'sw1', 'sst', 'sp1', '${me.id}', 'P${i}', 'marked', 'published', ${i}, ${i})`);
      f.db.exec(`insert into spray_problem_holds (problem_id, hold_id, role) values ('p${i}', 'a${i}', 'start'), ('p${i}', 'b${i}', 'finish')`);
    }
    const t0 = performance.now();
    const body = JSON.parse(await (await call(me.cookie)).text()) as { sprayProblems: { id: string; holds: { holdId: string }[] }[] };
    expect(performance.now() - t0).toBeLessThan(3000);
    expect(body.sprayProblems).toHaveLength(200);
    for (const [i, p] of body.sprayProblems.entries()) expect(p.holds.map((h) => h.holdId)).toEqual([`a${i}`, `b${i}`]);
  });
});
