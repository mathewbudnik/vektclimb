// A browse card's comment count is the comment list's `total` for the same viewer.
import { beforeEach, describe, expect, it } from 'vitest';
import { SprayCommentsPageSchema, SprayProblemPageSchema } from '@vekt/shared';
import { call, db, setup, uuid, world, type P, type World } from './spray-social-helpers';

beforeEach(() => void setup());

const comment = (problem: string, author: string, over: { deleted?: boolean; held?: boolean } = {}) => {
  const id = uuid();
  db()
    .prepare('insert into spray_comments (id, problem_id, author_id, body, created_at, deleted_at) values (?, ?, ?, ?, ?, ?)')
    .run(id, problem, author, 'nice', Date.now(), over.deleted ? Date.now() : null);
  if (over.held) db().prepare("insert into moderation_holds (target_type, target_id, held_at) values ('spray_comment', ?, 1)").run(id);
  return id;
};
const counts = async (x: World, p: P) => {
  const page = SprayProblemPageSchema.parse(await (await call('GET', `/api/spray/photos/${x.p2}/problems`, p)).json());
  const card = page.items.find((i) => i.id === x.a)!.comments;
  const list = SprayCommentsPageSchema.parse(await (await call('GET', `/api/spray/problems/${x.a}/comments`, p)).json()).total;
  return { card, list };
};

describe('card comment count', () => {
  it('counts what the comment list shows that viewer', async () => {
    const x = await world();
    comment(x.a, x.P.id);
    comment(x.a, x.Q.id);
    comment(x.a, x.Q.id, { deleted: true });
    comment(x.a, x.T.id); // hidden name: still counted, as "A climber"
    comment(x.a, x.Z.id); // deleted account
    comment(x.a, x.R.id, { held: true }); // its author still sees it
    const reported = comment(x.a, x.S.id);
    db().prepare("insert into reports (id, reporter_id, target_type, target_id, reason, created_at) values (?, ?, 'spray_comment', ?, 'spam', 1)").run(uuid(), x.M.id, reported);
    comment(x.a, x.X.id);
    db().prepare('insert into blocks (blocker_id, blocked_id, created_at) values (?, ?, 1)').run(x.O.id, x.X.id);
    db().prepare('insert into blocks (blocker_id, blocked_id, created_at) values (?, ?, 1)').run(x.Q.id, x.X.id);
    comment(x.b, x.Q.id); // another problem's

    for (const [p, n] of [[x.P, 5], [x.R, 6], [x.M, 4], [x.O, 4], [x.Q, 4], [x.X, 4]] as const) {
      expect(await counts(x, p)).toEqual({ card: n, list: n });
    }
  });
});
