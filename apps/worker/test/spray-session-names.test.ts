// Spray sends by name: the feed's session card says how many were on the spray wall and the hardest one's name, and the session rows
// name the problem. A name shows only while this viewer could open the problem.
import { beforeEach, describe, expect, it } from 'vitest';
import { FeedResponseSchema, SessionDetailSchema, SessionsSchema } from '@vekt/shared';
import { call, db, logSpray, setup, uuid, world, type P, type World } from './spray-social-helpers';

let x: World;
beforeEach(async () => {
  setup();
  x = await world();
});

const send = async (p: P, problem: string) => expect((await logSpray(p, problem)).status).toBe(201);
const follow = async (p: P, of: P) => expect((await call('POST', `/api/follows/${of.id}`, p)).ok).toBe(true);
const card = async (viewer: P, author: P) => {
  const feed = FeedResponseSchema.parse(await (await call('GET', '/api/feed', viewer)).json());
  return feed.cards.find((c) => c.type === 'session' && c.person.userId === author.id) as { sends: number; spray?: unknown } | undefined;
};
const detail = async (viewer: P, author: P) => {
  const day = (db().prepare('select day from spray_logs where user_id = ? limit 1').get(author.id) as { day: string }).day;
  return SessionDetailSchema.parse(await (await call('GET', `/api/sessions/${author.id}/sst/${day}`, viewer)).json());
};
const names = async (viewer: P, author: P) =>
  Object.fromEntries((await detail(viewer, author)).climbs.map((c) => [c.spray!.problemId, c.problemName]));

describe('spray sends by name', () => {
  it('counts them on the card with the hardest name, ungraded last', async () => {
    await follow(x.R, x.Q);
    await send(x.Q, x.vq); // ungraded
    await send(x.Q, x.a); // V4 Alpha
    await send(x.Q, x.b); // V6 Bravo
    expect(await card(x.R, x.Q)).toMatchObject({ sends: 3, spray: { sends: 3, hardestName: 'Bravo' } });
    db().prepare('update spray_problems set deleted_at = 1 where id in (?, ?)').run(x.b, x.a);
    expect(await card(x.R, x.Q)).toMatchObject({ spray: { sends: 3, hardestName: 'Vee query' } });
    db().prepare('update spray_problems set deleted_at = 1 where id = ?').run(x.vq);
    expect(await card(x.R, x.Q)).toMatchObject({ spray: { sends: 3, hardestName: null } });
  });

  it('names each row on the session page and on your own sessions', async () => {
    await send(x.Q, x.a);
    await send(x.Q, x.b);
    await follow(x.R, x.Q);
    expect(await names(x.R, x.Q)).toEqual({ [x.a]: 'Alpha', [x.b]: 'Bravo' });
    expect((await detail(x.R, x.Q)).climbs[0]!.wall).toBe('Spray wall · Steep');
    const mine = SessionsSchema.parse(await (await call('GET', '/api/me/sessions', x.Q)).json());
    expect(mine.sessions[0]!.climbs.map((c) => c.problemName).sort()).toEqual(['Alpha', 'Bravo']);
  });

  it('gives no name the viewer could not open: blocked setter, reported, held, hidden', async () => {
    await follow(x.R, x.Q);
    await send(x.Q, x.a);
    await send(x.Q, x.b);
    db().prepare('update spray_problems set grade = 2 where id = ?').run(x.b);
    const only = async (name: string | null, rows: Record<string, string | null>) => {
      expect(await card(x.R, x.Q)).toMatchObject({ spray: { sends: 2, hardestName: name } });
      expect(await names(x.R, x.Q)).toEqual(rows);
    };
    const rowsWithoutA = { [x.a]: null, [x.b]: 'Bravo' };
    // R blocks the setter of `a`, then the setter blocks R.
    for (const [blocker, blocked] of [[x.R.id, x.P.id], [x.P.id, x.R.id]]) {
      db().prepare('insert into blocks (blocker_id, blocked_id, created_at) values (?, ?, 1)').run(blocker!, blocked!);
      await only('Bravo', rowsWithoutA);
      db().exec('delete from blocks');
    }
    db().prepare("insert into reports (id, reporter_id, target_type, target_id, reason, created_at) values (?, ?, 'spray_problem', ?, 'spam', 1)").run(uuid(), x.R.id, x.a);
    await only('Bravo', rowsWithoutA);
    db().exec('delete from reports');
    for (const [hide, show] of [
      ['update spray_problems set hidden_at = 1 where id = ?', 'update spray_problems set hidden_at = null where id = ?'],
      ["insert into moderation_holds (target_type, target_id, held_at) values ('spray_problem', ?, 1)", "delete from moderation_holds where target_id = ?"],
    ]) {
      db().prepare(hide!).run(x.a);
      await only('Bravo', rowsWithoutA);
      db().prepare(show!).run(x.a);
    }
    await only('Alpha', { [x.a]: 'Alpha', [x.b]: 'Bravo' });
  });

  it('has a null spray line on a card with no spray send', async () => {
    await follow(x.R, x.Q);
    const { id: wall } = db().prepare("select id from walls where gym_id = 'sst' limit 1").get() as { id: string };
    db().exec(`insert into sets (id, wall_id, status, started_at) values ('ns1', '${wall}', 'turf', 1)`);
    db().exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature) values ('nc1', 'ns1', 1, 0, 0, 'V2', 2, '#7f0f7e', '[]', 0)`);
    const at = Date.now() - 1000;
    db().exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
      values ('na1', 'nca1', '${x.Q.id}', 'nc1', 'ns1', '${wall}', 'sst', 'vekt', 0, 'CORE', ${at}, ${at}, 'verified', 1)`);
    expect(await card(x.R, x.Q)).toMatchObject({ sends: 1, spray: null });
  });
});
