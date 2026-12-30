// purgeDeleted: the nightly purge of accounts deleted more than 30 days ago (spec C1 safety and privacy).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { weekOf } from '@vekt/engine';
import { LeagueBoardSchema } from '@vekt/shared';
import { app } from '../src/index';
import { ensureWeek } from '../src/league';
import { purgeDeleted } from '../src/purge';
import { DAY, HOUR, addPlayer, fixture, type Fixture } from './sets-fixture';

const NOW = Date.UTC(2026, 10, 25, 18); // Wed 25 Nov, 12:00 CST
const TZ = 'America/Chicago';
const THIS_WEEK = weekOf(NOW, TZ).start;
const LAST_WEEK = weekOf(THIS_WEEK - 1, TZ).start;
const ORIGIN = 'http://localhost';
let f: Fixture;
let rebuilds: string[];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  rebuilds = [];
  const room = { getState: async () => ({ layers: [] }), rebuild: async (slug?: string) => void rebuilds.push(slug ?? ''), forgetNames: async () => {} };
  (f.env as { GYM_ROOM: unknown }).GYM_ROOM = { idFromName: (n: string) => n, get: () => room };
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 20 * DAY})`);
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, is_feature) values
    ('c1', 's1', 0, 0, 0, 'V4', 4, '#000', 1), ('c2', 's1', 1, 0, 0, 'V4', 4, '#000', 0)`);
});
afterEach(() => vi.useRealTimers());

const deleted = (id: string, daysAgo: number) => {
  addPlayer(f.db, id, id === 'mate' ? 'Mate' : id);
  f.db.exec(`update players set deleted_at = ${NOW - daysAgo * DAY} where id = '${id}'`);
};

const ascent = (id: string, user: string, climb: string) =>
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
    values ('${id}', 'c-${id}', '${user}', '${climb}', 's1', 'w1', 'sst', 'vekt', 0, 'CORE', ${NOW - 5 * DAY}, ${NOW - 5 * DAY}, 'verified', 1)`);

/** One row in every table that holds the player, plus a crewmate's rows that point at them. */
function seedEverything(id: string) {
  const t = NOW - 5 * DAY;
  f.db.exec(`insert into user (id, name, email, created_at, updated_at) values ('${id}', '${id}', '${id}@example.invalid', ${t}, ${t})`);
  f.db.exec(`insert into session (id, expires_at, token, created_at, updated_at, user_id) values ('sess-${id}', ${NOW + DAY}, 'tok-${id}', ${t}, ${t}, '${id}')`);
  f.db.exec(`insert into account (id, account_id, provider_id, user_id, created_at, updated_at) values ('acc-${id}', '${id}', 'google', '${id}', ${t}, ${t})`);
  ascent(`a-${id}`, id, 'c1');
  f.db.exec(`insert into ascent_voids (ascent_id, user_id, client_id, voided_at) values ('a-${id}', '${id}', 'c-a-${id}', ${t})`);
  f.db.exec(`insert into bank_events (id, set_id, tier, user_id, xp, share, created_at) values ('be-${id}', 's1', 'CORE', '${id}', 30, 'top', ${t})`);
  f.db.exec(`insert into banners (id, user_id, set_id, tier, created_at) values ('bn-${id}', '${id}', 's1', 'CORE', ${t})`);
  f.db.exec(`insert into crew_attempts (user_id, at) values ('${id}', ${t})`);
  f.db.exec(`insert into export_requests (user_id, at) values ('${id}', ${t})`);
  f.db.exec(`insert into xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) values ('x-${id}', '${id}', 'sst', 30, 'send', 'a-${id}', ${t})`);
  f.db.exec(`insert into player_tiers (user_id, gym_id, tier) values ('${id}', 'sst', 'CORE')`);
  f.db.exec(`insert into player_grades (user_id, gym_id, seen_at) values ('${id}', 'sst', ${t})`);
  f.db.exec(`insert into climb_scouts (id, climb_id, user_id, ascent_id, at) values ('cs-${id}', 'c1', '${id}', 'a-${id}', ${t})`);
  f.db.exec(`insert into log_requests (user_id, at) values ('${id}', ${t})`);
  f.db.exec(`insert into visits (user_id, gym_id, local_day, first_seen, last_seen) values ('${id}', 'sst', '2026-11-24', ${t}, ${t})`);
  f.db.exec(`insert into climb_tags (user_id, climb_id, terrain, at) values ('${id}', 'c1', 'terrain-slab', ${t})`);
  f.db.exec(`insert into climb_ratings (user_id, climb_id, stars, grade_vote, created_at, updated_at) values ('${id}', 'c1', 4, 1, ${t}, ${t})`);
  f.db.exec(`insert into climb_tries (user_id, climb_id, gym_id, day, tries, updated_at) values ('${id}', 'c1', 'sst', '2026-11-24', 3, ${t})`);
  f.db.exec(`insert into projects (user_id, climb_id, created_at) values ('${id}', 'c1', ${t})`);
  f.db.exec(`insert into weekly_goals (user_id, week_start, sessions, updated_at) values ('${id}', '2026-11-23', 3, ${t})`);
  f.db.exec(`insert into streak_pauses (user_id, week_start, created_at) values ('${id}', '2026-11-23', ${t})`);
  f.db.exec(`insert into kaya_links (user_id, kaya_username, status) values ('${id}', 'k-${id}', 'linked')`);
  f.db.exec(`update climbs set fa_user_id = '${id}', fa_name = 'Their line', fa_at = ${t} where id = 'c1'`);
  f.db.exec(`insert into league_members (gym_id, week_start, user_id, floor, group_no) values ('sst', ${THIS_WEEK}, '${id}', 0, 0)`);
  f.db.exec(`insert into blocks (blocker_id, blocked_id, created_at) values ('${id}', 'mate', ${t}), ('mate', '${id}', ${t})`);
  f.db.exec(`insert into reports (id, reporter_id, target_type, target_id, reason, created_at) values ('rp-${id}', '${id}', 'player', 'mate', 'spam', ${t})`);
  f.db.exec(`insert into layer_events (id, gym_id, layer_key, unit, unit_kind, tier, type, user_id, prev_user_id, at) values
    ('le1-${id}', 'sst', 'w1:CORE', 'w1', 'wall', 'CORE', 'held', '${id}', 'mate', ${t}),
    ('le2-${id}', 'sst', 'w1:CORE', 'w1', 'wall', 'CORE', 'held', 'mate', '${id}', ${t + 1})`);
  // Reactions: theirs on the mate's send, and the mate's on their send, banner and FA.
  f.db.exec(`insert into reactions (id, user_id, target_type, target_id, kind, created_at) values
    ('r1-${id}', '${id}', 'ascent', 'a-mate', 'SEND', ${t}),
    ('r2-${id}', 'mate', 'ascent', 'a-${id}', 'SEND', ${t}),
    ('r3-${id}', 'mate', 'banner', 'bn-${id}', 'SEND', ${t}),
    ('r4-${id}', 'mate', 'fa', 'c1', 'SEND', ${t})`);
  // Mate's Respect on their session and a milestone (target ids start with the author's id).
  f.db.exec(`insert into reactions (id, user_id, target_type, target_id, kind, created_at) values
    ('r5-${id}', 'mate', 'session', '${id}:sst:2026-11-24', 'RESPECT', ${t}),
    ('r6-${id}', 'mate', 'milestone', '${id}:grade:5', 'RESPECT', ${t})`);
  // A setter who also climbs: staff row linked to them, push devices and prefs.
  f.db.exec(`insert into setter_staff (id, gym_id, email, user_id, name, role, added_at) values ('ss-${id}', 'sst', '${id}@example.invalid', '${id}', '${id}', 'setter', ${t})`);
  f.db.exec(`insert into setter_push_subs (id, user_id, apns_token, created_at) values ('sps-${id}', '${id}', 'tok${id}', ${t})`);
  f.db.exec(`insert into setter_push_prefs (user_id, off_json) values ('${id}', '[]')`);
  f.db.exec(`insert into follows (follower_id, followee_id, created_at) values ('${id}', 'mate', ${t}), ('mate', '${id}', ${t})`);
  f.db.exec(`insert into session_privacy (user_id, gym_slug, day, private, updated_at) values ('${id}', 'sst', '2026-11-24', 1, ${t}), ('mate', 'sst', '2026-11-24', 1, ${t})`);
  f.db.exec(`insert into climb_comments (id, climb_id, author_id, parent_id, body, created_at) values
    ('kc-${id}', 'c1', '${id}', null, 'theirs', ${t}), ('kc-mate-${id}', 'c1', 'mate', null, 'mates', ${t})`);
  f.db.exec(`insert into reports (id, reporter_id, target_type, target_id, reason, created_at) values ('rpk-${id}', 'mate', 'climb_comment', 'kc-${id}', 'spam', ${t})`);
  f.db.exec(`insert into moderation_holds (target_type, target_id, held_at) values ('climb_comment', 'kc-${id}', ${t})`);
  f.db.exec(`insert into gym_follows (user_id, gym_slug, created_at) values ('${id}', 'sst', ${t})`);
  f.db.exec(`insert into logbook_imports (id, user_id, created_at, rows_added) values ('li-${id}', '${id}', ${t}, 1)`);
  f.db.exec(`insert into imported_sends (id, import_id, user_id, day, at, grade_label, grade_numeric, flash, row_key, created_at) values ('is-${id}', 'li-${id}', '${id}', '2024-03-15', ${t}, 'V4', 4, 0, 'k-${id}', ${t})`);
  f.db.exec(`insert into gym_posts (id, gym_id, author_id, staff_id, body, created_at) values
    ('gpost-${id}', 'sst', '${id}', null, 'theirs', ${t}), ('gpost-mate-${id}', 'sst', 'mate', null, 'mates', ${t})`);
  f.db.exec(`insert into reports (id, reporter_id, target_type, target_id, reason, created_at) values ('rpg-${id}', 'mate', 'gym_post', 'gpost-${id}', 'spam', ${t})`);
  f.db.exec(`insert into moderation_holds (target_type, target_id, held_at) values ('gym_post', 'gpost-${id}', ${t})`);
  f.db.exec(`insert into lists (id, owner_id, name, is_public, created_at, updated_at) values ('l-${id}', '${id}', 'Theirs', 1, ${t}, ${t}), ('l-mate-${id}', 'mate', 'Mates', 1, ${t}, ${t})`);
  f.db.exec(`insert into list_items (list_id, climb_id, added_at) values ('l-${id}', 'c1', ${t}), ('l-mate-${id}', 'c1', ${t})`);
  f.db.exec(`insert into reports (id, reporter_id, target_type, target_id, reason, created_at) values ('rpl-${id}', 'mate', 'list', 'l-${id}', 'spam', ${t})`);
  f.db.exec(`insert into moderation_holds (target_type, target_id, held_at) values ('list', 'l-${id}', ${t})`);
  f.db.exec(`insert or ignore into push_throttle (user_id, key, at) values ('mate', 'from:${id}', ${t}), ('mate', 'from:mate', ${t})`);
  f.db.exec(`insert or ignore into push_sent (user_id, item_id, at) values
    ('mate', 'social|follow:${id}', ${t}), ('mate', 'social|respect:session:mate:sst:2026-11-24:${id}', ${t}), ('mate', 'social|respect:milestone:mate:grade:5:${id}', ${t}),
    ('mate', 'social|grade:${id}:grade:5', ${t}), ('mate', 'social|follow:mate2', ${t}), ('mate', 'social|comment:k-${id}', ${t})`);
  f.kv.set(`recap/s1/${id}.svg`, '<svg/>');
}

const count = (sql: string, id: string) => (f.db.prepare(sql).get(id) as { n: number }).n;

const ROWS_OF: Record<string, string> = {
  ascents: 'select count(*) n from ascents where user_id = ?',
  ascent_voids: 'select count(*) n from ascent_voids where user_id = ?',
  bank_events: 'select count(*) n from bank_events where user_id = ?',
  banners: 'select count(*) n from banners where user_id = ?',
  crew_attempts: 'select count(*) n from crew_attempts where user_id = ?',
  export_requests: 'select count(*) n from export_requests where user_id = ?',
  xp_ledger: 'select count(*) n from xp_ledger where user_id = ?',
  player_tiers: 'select count(*) n from player_tiers where user_id = ?',
  player_grades: 'select count(*) n from player_grades where user_id = ?',
  climb_scouts: 'select count(*) n from climb_scouts where user_id = ?',
  log_requests: 'select count(*) n from log_requests where user_id = ?',
  visits: 'select count(*) n from visits where user_id = ?',
  climb_tags: 'select count(*) n from climb_tags where user_id = ?',
  climb_ratings: 'select count(*) n from climb_ratings where user_id = ?',
  climb_tries: 'select count(*) n from climb_tries where user_id = ?',
  projects: 'select count(*) n from projects where user_id = ?',
  weekly_goals: 'select count(*) n from weekly_goals where user_id = ?',
  streak_pauses: 'select count(*) n from streak_pauses where user_id = ?',
  follows: 'select count(*) n from follows where follower_id = ?1 or followee_id = ?1',
  session_privacy: 'select count(*) n from session_privacy where user_id = ?',
  climb_comments: 'select count(*) n from climb_comments where author_id = ?',
  reports_on_climb_comments: "select count(*) n from reports where target_type = 'climb_comment' and target_id = 'kc-' || ?",
  holds_on_climb_comments: "select count(*) n from moderation_holds where target_type = 'climb_comment' and target_id = 'kc-' || ?",
  gym_follows: 'select count(*) n from gym_follows where user_id = ?',
  imported_sends: 'select count(*) n from imported_sends where user_id = ?',
  logbook_imports: 'select count(*) n from logbook_imports where user_id = ?',
  gym_posts: 'select count(*) n from gym_posts where author_id = ?',
  reports_on_gym_posts: "select count(*) n from reports where target_type = 'gym_post' and target_id = 'gpost-' || ?",
  holds_on_gym_posts: "select count(*) n from moderation_holds where target_type = 'gym_post' and target_id = 'gpost-' || ?",
  lists: 'select count(*) n from lists where owner_id = ?',
  list_items: "select count(*) n from list_items where list_id = 'l-' || ?",
  reports_on_lists: "select count(*) n from reports where target_type = 'list' and target_id = 'l-' || ?",
  holds_on_lists: "select count(*) n from moderation_holds where target_type = 'list' and target_id = 'l-' || ?",
  kaya_links: 'select count(*) n from kaya_links where user_id = ?',
  reactions_made: 'select count(*) n from reactions where user_id = ?',
  reactions_on_sessions: "select count(*) n from reactions where target_type in ('session', 'milestone') and target_id like ?1 || ':%'",
  setter_push_subs: 'select count(*) n from setter_push_subs where user_id = ?',
  setter_push_prefs: 'select count(*) n from setter_push_prefs where user_id = ?',
  setter_staff_link: 'select count(*) n from setter_staff where user_id = ?',
  reactions_on_them: "select count(*) n from reactions where target_id in (?1 || '', 'a-' || ?1, 'bn-' || ?1, 'c1')",
  league_members: 'select count(*) n from league_members where user_id = ?',
  blocks: 'select count(*) n from blocks where blocker_id = ?1 or blocked_id = ?1',
  reports: 'select count(*) n from reports where reporter_id = ?',
  crew_members: 'select count(*) n from crew_members where user_id = ?',
  crews: 'select count(*) n from crews where created_by = ?',
  account: 'select count(*) n from account where user_id = ?',
  session: 'select count(*) n from session where user_id = ?',
  user: 'select count(*) n from user where id = ?',
  players: 'select count(*) n from players where id = ?',
  layer_events: 'select count(*) n from layer_events where user_id = ?1 or prev_user_id = ?1',
  climbs_fa: 'select count(*) n from climbs where fa_user_id = ?',
  sent_naming_them: "select count(*) n from push_sent where user_id = 'mate' and (item_id in ('social|follow:' || ?1, 'social|grade:' || ?1 || ':grade:5') or item_id like 'social|respect:%:' || ?1)",
  throttle_naming_them: "select count(*) n from push_throttle where key = 'from:' || ?",
};
const rowsOf = (id: string) => Object.fromEntries(Object.entries(ROWS_OF).map(([t, sql]) => [t, count(sql, id)]));

describe('purgeDeleted', () => {
  beforeEach(() => {
    addPlayer(f.db, 'mate', 'Mate');
    ascent('a-mate', 'mate', 'c2');
    f.kv.set('recap/s1/mate.svg', '<svg/>');
  });

  it('leaves a player deleted 29 days ago alone', async () => {
    deleted('recent', 29);
    seedEverything('recent');
    const before = rowsOf('recent');
    expect(await purgeDeleted(f.env, NOW)).toEqual({ purged: 0 });
    expect(rowsOf('recent')).toEqual(before);
    expect(before.players).toBe(1);
    expect(f.kv.has('recap/s1/recent.svg')).toBe(true);
    expect(rebuilds).toEqual([]);
  });

  it('removes every row of a player deleted 31 days ago', async () => {
    deleted('gone', 31);
    seedEverything('gone');
    expect(await purgeDeleted(f.env, NOW)).toEqual({ purged: 1 });
    expect(Object.values(rowsOf('gone')).every((n) => n === 0), JSON.stringify(rowsOf('gone'))).toBe(true);
    // The history stays, without them in it.
    expect(f.db.prepare("select user_id, prev_user_id from layer_events where id like 'le%' order by id").all()).toEqual([
      { user_id: null, prev_user_id: 'mate' },
      { user_id: 'mate', prev_user_id: null },
    ]);
    expect(f.db.prepare("select fa_name from climbs where id = 'c1'").get()).toEqual({ fa_name: null });
    expect(f.kv.has('recap/s1/gone.svg')).toBe(false);
    // The crewmate's own rows are untouched.
    expect(count('select count(*) n from ascents where user_id = ?', 'mate')).toBe(1);
    expect(count('select count(*) n from session_privacy where user_id = ?', 'mate')).toBe(1);
    expect(count("select count(*) n from push_throttle where key = 'from:' || ?", 'mate')).toBe(1);
    expect(count("select count(*) n from push_sent where item_id in ('social|follow:mate2', 'social|comment:k-gone') and ?1 = ?1", 'mate')).toBe(2); // other ids stay // another actor's throttle row stays
    expect(count('select count(*) n from climb_comments where author_id = ?', 'mate')).toBe(1); // the crewmate's own comment stays
    expect(count('select count(*) n from gym_posts where author_id = ?', 'mate')).toBe(1); // and the other staff member's gym post
    expect(count('select count(*) n from lists where owner_id = ?', 'mate')).toBe(1); // the crewmate's list, with the same climb, stays
    expect(count("select count(*) n from list_items where list_id = 'l-mate-gone' and ?1 = ?1", 'mate')).toBe(1);
    expect(f.kv.has('recap/s1/mate.svg')).toBe(true);
    expect(rebuilds).toEqual(['sst']);
  });

  it('removes spray drafts and deleted problems with their rows, and leaves a published one anonymous (S3)', async () => {
    deleted('gone', 31);
    f.db.exec(`insert into spray_walls (id, gym_id, name, angle_deg, status, current_photo_id, created_at, updated_at, published_at) values ('sw1', 'sst', 'Spray A', 40, 'published', 'sp1', 1, 1, 1)`);
    f.db.exec(`insert into spray_wall_photos (id, wall_id, gym_id, version, blob_key, content_type, bytes, width, height, created_at, published_at) values ('sp1', 'sw1', 'sst', 1, 'k', 'image/jpeg', 1, 2048, 1536, 1, 1)`);
    f.db.exec(`insert into spray_holds (id, photo_id, wall_id, points, created_at, updated_at) values
      ('sh1', 'sp1', 'sw1', '[[0.1,0.1],[0.2,0.1],[0.2,0.2]]', 1, 1), ('sh2', 'sp1', 'sw1', '[[0.5,0.5],[0.6,0.5],[0.6,0.6]]', 1, 1)`);
    for (const [id, owner, status, gone] of [['pr', 'gone', 'published', 'null'], ['dr', 'gone', 'draft', 'null'], ['del', 'gone', 'published', '5'], ['mine', 'mate', 'draft', 'null']] as const) {
      f.db.exec(`insert into spray_problems (id, wall_id, gym_id, photo_id, setter_id, name, description, foot_rule, status, created_at, updated_at, published_at, deleted_at)
        values ('${id}', 'sw1', 'sst', 'sp1', '${owner}', 'Line ${id}', 'About ${id}', 'marked', '${status}', 1, 1, ${status === 'published' ? 1 : 'null'}, ${gone})`);
      f.db.exec(`insert into spray_problem_holds (problem_id, hold_id, role) values ('${id}', 'sh1', 'start'), ('${id}', 'sh2', 'finish')`);
      f.db.exec(`insert into reports (id, reporter_id, target_type, target_id, reason, created_at) values ('rp-${id}', 'mate', 'spray_problem', '${id}', 'spam', 1)`);
      f.db.exec(`insert into moderation_holds (target_type, target_id, held_at) values ('spray_problem', '${id}', 1)`);
    }
    f.db.exec(`insert into spray_problem_saves (id, problem_id, user_id, kind, created_at) values ('sv1', 'pr', 'gone', 'create', 1), ('sv2', 'mine', 'mate', 'create', 1)`);
    expect(await purgeDeleted(f.env, NOW)).toEqual({ purged: 1 });

    const ids = (sql: string) => (f.db.prepare(sql).all() as { id: string }[]).map((r) => r.id).sort();
    expect(ids('select id from spray_problems')).toEqual(['mine', 'pr']);
    expect(ids("select distinct problem_id as id from spray_problem_holds")).toEqual(['mine', 'pr']);
    expect(ids("select target_id as id from reports where target_type = 'spray_problem'")).toEqual(['mine', 'pr']);
    expect(ids("select target_id as id from moderation_holds where target_type = 'spray_problem'")).toEqual(['mine', 'pr']);
    expect(ids('select id from spray_problem_saves')).toEqual(['sv2']);
    // The published one stays, anonymous, with its name, description and holds; another player's draft is untouched.
    expect(f.db.prepare("select setter_id, name, description from spray_problems where id = 'pr'").get()).toEqual({ setter_id: null, name: 'Line pr', description: 'About pr' });
    expect(f.db.prepare("select setter_id from spray_problems where id = 'mine'").get()).toEqual({ setter_id: 'mate' });
    expect(f.db.prepare("select count(*) n from spray_problem_holds where problem_id = 'pr'").get()).toEqual({ n: 2 });
  });

  it('removes what a player did on spray problems, and what others left on a problem that goes with it (S5)', async () => {
    deleted('gone', 31);
    f.db.exec(`insert into spray_walls (id, gym_id, name, angle_deg, status, current_photo_id, created_at, updated_at, published_at) values ('sw1', 'sst', 'Spray A', 40, 'published', 'sp1', 1, 1, 1)`);
    f.db.exec(`insert into spray_wall_photos (id, wall_id, gym_id, version, blob_key, content_type, bytes, width, height, created_at, published_at) values ('sp1', 'sw1', 'sst', 1, 'k', 'image/jpeg', 1, 2048, 1536, 1, 1)`);
    // pub: published by gone. gone1: deleted by gone, others only attempted it. gone2: deleted by gone, mate sent it. mine: mate's.
    for (const [id, owner, deletedAt] of [['pub', 'gone', 'null'], ['gone1', 'gone', '5'], ['gone2', 'gone', '5'], ['mine', 'mate', 'null']] as const) {
      f.db.exec(`insert into spray_problems (id, wall_id, gym_id, photo_id, setter_id, name, grade, foot_rule, status, created_at, updated_at, published_at, deleted_at)
        values ('${id}', 'sw1', 'sst', 'sp1', '${owner}', 'Line ${id}', 3, 'marked', 'published', 1, 1, 1, ${deletedAt})`);
      f.db.exec(`insert into spray_grade_history (problem_id, grade, at) values ('${id}', 3, 1)`);
    }
    const log = (id: string, user: string, problem: string, result: string, voided = 'null') =>
      f.db.exec(`insert into spray_logs (id, client_id, user_id, problem_id, wall_id, gym_id, result, tries, day, at, logged_at, updated_at, voided_at)
        values ('${id}', 'c-${id}', '${user}', '${problem}', 'sw1', 'sst', '${result}', null, '2026-11-01', 1, 1, 1, ${voided})`);
    log('l1', 'gone', 'mine', 'send');
    log('l2', 'mate', 'pub', 'send');
    log('l3', 'mate', 'gone1', 'attempt');
    log('l4', 'mate', 'gone1', 'send', '9');
    log('l5', 'mate', 'gone2', 'flash');
    f.db.exec(`insert into spray_likes (user_id, problem_id, created_at) values ('gone', 'mine', 1), ('mate', 'pub', 1), ('mate', 'gone1', 1), ('mate', 'gone2', 1)`);
    f.db.exec(`insert into spray_votes (user_id, problem_id, grade, created_at, updated_at) values ('gone', 'mine', 4, 1, 1), ('mate', 'pub', 4, 1, 1), ('mate', 'gone1', 4, 1, 1)`);
    f.db.exec(`insert into spray_acts (id, user_id, kind, created_at) values ('a1', 'gone', 'log', 1), ('a2', 'mate', 'log', 1)`);
    f.db.exec(`insert into spray_comments (id, problem_id, author_id, body, created_at) values ('c1', 'mine', 'gone', 'by gone', 1), ('c2', 'pub', 'mate', 'by mate', 1), ('c3', 'gone1', 'mate', 'on a goner', 1), ('c4', 'gone2', 'mate', 'on a kept one', 1)`);
    for (const c of ['c1', 'c3']) {
      f.db.exec(`insert into reports (id, reporter_id, target_type, target_id, reason, created_at) values ('rp-${c}', 'x', 'spray_comment', '${c}', 'spam', 1)`);
      f.db.exec(`insert into moderation_holds (target_type, target_id, held_at) values ('spray_comment', '${c}', 1)`);
    }
    expect(await purgeDeleted(f.env, NOW)).toEqual({ purged: 1 });

    const ids = (sql: string) => (f.db.prepare(sql).all() as { id: string }[]).map((r) => r.id).sort();
    // gone's own rows go; mate's on problems that stay, and gone2 (mate sent it), stay.
    expect(ids('select id from spray_logs')).toEqual(['l2', 'l5']);
    expect(ids("select problem_id as id from spray_likes")).toEqual(['gone2', 'pub']);
    expect(ids("select problem_id as id from spray_votes")).toEqual(['pub']);
    expect(ids('select id from spray_acts')).toEqual(['a2']);
    expect(ids('select id from spray_comments')).toEqual(['c2', 'c4']);
    expect(ids("select target_id as id from reports where target_type = 'spray_comment'")).toEqual([]);
    expect(ids("select target_id as id from moderation_holds where target_type = 'spray_comment'")).toEqual([]);
    // gone1 (nobody else sent it) is hard-deleted with its history; gone2 and pub stay, anonymous; mate's own problem is untouched.
    expect(ids('select id from spray_problems')).toEqual(['gone2', 'mine', 'pub']);
    expect(ids('select problem_id as id from spray_grade_history')).toEqual(['gone2', 'mine', 'pub']);
    expect(f.db.prepare("select setter_id from spray_problems where id = 'gone2'").get()).toEqual({ setter_id: null });
  });

  it('a climber reads a purged setter’s published problem with no setter (S3)', async () => {
    deleted('gone', 31);
    f.db.exec(`insert into spray_walls (id, gym_id, name, angle_deg, status, current_photo_id, created_at, updated_at, published_at) values ('sw1', 'sst', 'Spray A', 40, 'published', 'sp1', 1, 1, 1)`);
    f.db.exec(`insert into spray_wall_photos (id, wall_id, gym_id, version, blob_key, content_type, bytes, width, height, created_at, published_at) values ('sp1', 'sw1', 'sst', 1, 'k', 'image/jpeg', 1, 2048, 1536, 1, 1)`);
    f.db.exec(`insert into spray_holds (id, photo_id, wall_id, points, created_at, updated_at) values ('sh1', 'sp1', 'sw1', '[[0.1,0.1],[0.2,0.1],[0.2,0.2]]', 1, 1), ('sh2', 'sp1', 'sw1', '[[0.5,0.5],[0.6,0.5],[0.6,0.6]]', 1, 1)`);
    f.db.exec(`insert into spray_problems (id, wall_id, gym_id, photo_id, setter_id, name, foot_rule, status, created_at, updated_at, published_at) values ('pr', 'sw1', 'sst', 'sp1', 'gone', 'Line', 'marked', 'published', 1, 1, 1)`);
    f.db.exec(`insert into spray_problem_holds (problem_id, hold_id, role) values ('pr', 'sh1', 'start'), ('pr', 'sh2', 'finish')`);
    expect(await purgeDeleted(f.env, NOW)).toEqual({ purged: 1 });
    const res = await app.request(`${ORIGIN}/api/auth/preview`, { method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': '10.7.3.1' }, body: JSON.stringify({ key: 'a'.repeat(32), name: 'Quin' }) }, f.env);
    const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    await app.request(`${ORIGIN}/api/me/profile`, { method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', cookie, 'cf-connecting-ip': '10.7.3.2' }, body: JSON.stringify({ displayName: 'Quin', birthYear: 1990 }) }, f.env);
    const read = await app.request(`${ORIGIN}/api/spray/problems/pr`, { headers: { cookie, 'cf-connecting-ip': '10.7.3.3' } }, f.env);
    expect(read.status).toBe(200);
    expect(await read.json()).toMatchObject({ id: 'pr', setter: null, own: false });
  });

  it('a purged private account leaves no players row', async () => {
    deleted('hush', 31);
    f.db.exec(`update players set private_account = 1 where id = 'hush'`);
    expect(await purgeDeleted(f.env, NOW)).toEqual({ purged: 1 });
    expect(count('select count(*) n from players where id = ?', 'hush')).toBe(0);
  });

  it('a purge takes height, reach and the first-run times with the players row (K22)', async () => {
    deleted('tall', 31);
    f.db.exec(`update players set height_cm = 187, reach_cm = 239, invited_at = ${NOW - DAY}, checklist_hidden_at = ${NOW - DAY} where id = 'tall'`);
    expect(await purgeDeleted(f.env, NOW)).toEqual({ purged: 1 });
    expect(count('select count(*) n from players where id = ?', 'tall')).toBe(0);
  });

  it('one rebuild per gym, however many players a run purges; a failed purge does not stop the rest', async () => {
    deleted('gone', 31);
    seedEverything('gone');
    deleted('gone2', 40);
    ascent('a-gone2', 'gone2', 'c2');
    deleted('stuck', 35);
    ascent('a-stuck', 'stuck', 'c2');
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    // A row in a table the purge doesn't know, pointing at the player: its batch fails and rolls back.
    f.db.exec(`create table extra (user_id text references players(id))`);
    f.db.exec(`insert into extra values ('stuck')`);
    expect(await purgeDeleted(f.env, NOW)).toEqual({ purged: 2 });
    expect(count('select count(*) n from players where id = ?', 'stuck')).toBe(1);
    expect(count('select count(*) n from ascents where user_id = ?', 'stuck')).toBe(1);
    expect(errors).toHaveBeenCalled();
    expect(rebuilds).toEqual(['sst']);
  });

  it('a failed rebuild after a purge is retried on the next run until it succeeds', async () => {
    deleted('gone', 31);
    ascent('a-gone', 'gone', 'c2');
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    let fail = true;
    const room = {
      getState: async () => ({ layers: [] }),
      rebuild: async (slug?: string) => {
        rebuilds.push(slug ?? '');
        if (fail) throw new Error('room down');
      },
      forgetNames: async () => {},
    };
    (f.env as { GYM_ROOM: unknown }).GYM_ROOM = { idFromName: (n: string) => n, get: () => room };

    expect(await purgeDeleted(f.env, NOW)).toEqual({ purged: 1 });
    expect(rebuilds).toEqual(['sst']);
    expect(errors).toHaveBeenCalled();
    // Nobody left to purge, but the gym still owes a rebuild.
    expect(await purgeDeleted(f.env, NOW + 10 * 60_000)).toEqual({ purged: 0 });
    expect(rebuilds).toEqual(['sst', 'sst']);
    fail = false;
    await purgeDeleted(f.env, NOW + 20 * 60_000);
    expect(rebuilds).toEqual(['sst', 'sst', 'sst']);
    await purgeDeleted(f.env, NOW + 30 * 60_000);
    expect(rebuilds).toEqual(['sst', 'sst', 'sst']); // done: no more rebuilds
  });

  it('players whose purge keeps failing go to the back of the queue, so the rest still go', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    f.db.exec(`create table extra (user_id text references players(id))`);
    // A full run's worth of stuck accounts, all deleted before the one that would purge fine.
    for (let i = 0; i < 50; i++) {
      deleted(`stuck${i}`, 40);
      f.db.exec(`insert into extra values ('stuck${i}')`);
    }
    deleted('gone', 31);
    expect(await purgeDeleted(f.env, NOW)).toEqual({ purged: 0 });
    expect(await purgeDeleted(f.env, NOW + 10 * 60_000)).toEqual({ purged: 1 });
    expect(count('select count(*) n from players where id = ?', 'gone')).toBe(0);
    expect((f.db.prepare("select count(*) n from players where id like 'stuck%'").get() as { n: number }).n).toBe(50);
    expect(errors).toHaveBeenCalled();
  });

  it('keeps finished league weeks and shows A climber on that board', async () => {
    deleted('gone', 31);
    f.db.exec(`insert into league_members (gym_id, week_start, user_id, floor, group_no, result, final_rank, final_veks) values
      ('sst', ${LAST_WEEK}, 'gone', 0, 0, 'up', 1, 90), ('sst', ${LAST_WEEK}, 'mate', 0, 0, 'stay', 2, 40),
      ('sst', ${THIS_WEEK}, 'gone', 1, 0, null, null, null)`);
    await purgeDeleted(f.env, NOW);
    expect(f.db.prepare('select week_start from league_members where user_id = ?').all('gone')).toEqual([{ week_start: LAST_WEEK }]);

    const board = async (q = '') =>
      LeagueBoardSchema.parse(await (await app.request(`${ORIGIN}/api/gyms/sst/league${q}`, { headers: { origin: ORIGIN } }, f.env)).json());
    expect((await board('?week=last')).rows.map((r) => r.displayName)).toEqual(['A climber', 'Mate']);
    // Opening this week from last week's rows (the cron's roll) doesn't bring them back.
    await ensureWeek(f.env.DB, 'sst', NOW);
    expect(f.db.prepare('select user_id from league_members where week_start = ?').all(THIS_WEEK)).toEqual([{ user_id: 'mate' }]);
  });

  it('hands a founded crew to the longest-standing member', async () => {
    deleted('gone', 31);
    addPlayer(f.db, 'm2');
    f.db.exec(`insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('k1', 'sst', 'Crimpers', 'INV1', 'gone', ${NOW - 9 * DAY})`);
    f.db.exec(`insert into crew_members (crew_id, user_id, joined_at) values
      ('k1', 'gone', ${NOW - 9 * DAY}), ('k1', 'mate', ${NOW - 3 * DAY}), ('k1', 'm2', ${NOW - 6 * DAY})`);
    expect(await purgeDeleted(f.env, NOW)).toEqual({ purged: 1 });
    expect(f.db.prepare("select created_by from crews where id = 'k1'").get()).toEqual({ created_by: 'm2' });
    expect(f.db.prepare("select user_id from crew_members where crew_id = 'k1' order by user_id").all()).toEqual([{ user_id: 'm2' }, { user_id: 'mate' }]);
  });

  it('a purged member leaves the crew\'s goals: months ahead follow the new size, the one under way stays', async () => {
    deleted('gone', 31);
    addPlayer(f.db, 'm2');
    f.db.exec(`insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('k1', 'sst', 'Crimpers', 'INV1', 'gone', 1), ('k2', 'sst', 'Others', 'INV2', 'gone', 1)`);
    f.db.exec(`insert into crew_members (crew_id, user_id, joined_at) values ('k1', 'gone', 1), ('k1', 'mate', 1), ('k2', 'm2', 1)`);
    f.db.exec(`insert into crew_goals (crew_id, month, pace, goal) values ('k1', '2026-11', 2, 16), ('k1', '2026-12', 2, 16), ('k2', '2026-12', 1, 8)`);
    expect(await purgeDeleted(f.env, NOW)).toEqual({ purged: 1 });
    expect(f.db.prepare('select crew_id, month, goal from crew_goals order by crew_id, month').all()).toEqual([
      { crew_id: 'k1', month: '2026-11', goal: 16 }, { crew_id: 'k1', month: '2026-12', goal: 8 }, { crew_id: 'k2', month: '2026-12', goal: 8 },
    ]);
  });

  it('deletes a crew whose only member is purged', async () => {
    deleted('gone', 31);
    f.db.exec(`insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('k1', 'sst', 'Solo', 'INV1', 'gone', ${NOW - 9 * DAY})`);
    f.db.exec(`insert into crew_members (crew_id, user_id, joined_at) values ('k1', 'gone', ${NOW - 9 * DAY})`);
    f.db.exec(`insert into crew_goals (crew_id, month, pace, goal) values ('k1', '2026-11', 1, 8), ('k1', '2026-12', 1, 4)`);
    expect(await purgeDeleted(f.env, NOW)).toEqual({ purged: 1 });
    expect(f.db.prepare('select count(*) n from crew_goals').get()).toEqual({ n: 0 });
    expect(f.db.prepare("select count(*) n from crews where id = 'k1'").get()).toEqual({ n: 0 });
  });

  it('the ledgers stay append-only for a player who is not deleted', () => {
    expect(() => f.db.exec("delete from ascents where user_id = 'mate'")).toThrow(/append-only/);
    f.db.exec(`insert into layer_events (id, gym_id, layer_key, unit, unit_kind, tier, type, user_id, prev_user_id, at) values
      ('le', 'sst', 'w1:CORE', 'w1', 'wall', 'CORE', 'held', 'mate', null, ${NOW - HOUR})`);
    expect(() => f.db.exec("update layer_events set user_id = null where id = 'le'")).toThrow(/append-only/);
  });
});

describe('purge of beta clips', () => {
  it('purge removes clips, their objects, reports and holds', async () => {
    deleted('gone', 31);
    addPlayer(f.db, 'rep', 'Rep');
    addPlayer(f.db, 'bystander', 'Bystander');
    f.db.exec(`insert into beta_clips (id, user_id, climb_id, gym_id, kind, duration_ms, bytes, content_type, has_poster, created_at) values
      ('k1', 'gone', 'c1', 'sst', 'send', 1, 1, 'video/mp4', 1, ${NOW}), ('k2', 'gone', 'c2', 'sst', 'try', 1, 1, 'video/quicktime', 0, ${NOW}),
      ('k3', 'bystander', 'c1', 'sst', 'send', 1, 1, 'video/mp4', 0, ${NOW})`);
    for (const key of ['beta/k1.mp4', 'beta/k1.jpg', 'beta/k2.mov', 'beta/k3.mp4']) f.r2.set(key, { bytes: new Uint8Array(1), contentType: 'x' } as never);
    f.db.exec(`insert into reports (id, reporter_id, target_type, target_id, reason, created_at) values
      ('r1', 'rep', 'clip', 'k1', 'other', ${NOW}), ('r2', 'rep', 'clip', 'k3', 'other', ${NOW})`);
    f.db.exec(`insert into moderation_holds (target_type, target_id, held_at) values ('clip', 'k1', ${NOW}), ('clip', 'k3', ${NOW})`);
    expect(await purgeDeleted(f.env, NOW)).toEqual({ purged: 1 });
    expect(f.db.prepare('select id from beta_clips').all()).toEqual([{ id: 'k3' }]);
    expect([...f.r2.keys()]).toEqual(['beta/k3.mp4']);
    expect(f.db.prepare("select target_id from reports where target_type = 'clip'").all()).toEqual([{ target_id: 'k3' }]);
    expect(f.db.prepare("select target_id from moderation_holds where target_type = 'clip'").all()).toEqual([{ target_id: 'k3' }]);
  });
});

describe('purge of missing-climb reports (K23)', () => {
  it('removes the purged player\'s rows and leaves another reporter\'s on the same wall', async () => {
    deleted('gone', 31);
    addPlayer(f.db, 'rep', 'Rep');
    f.db.exec(`insert into reports (id, reporter_id, target_type, target_id, reason, note, created_at) values
      ('m1', 'gone', 'missing_climb', 'w1', 'missing_climb', 'x', ${NOW}), ('m2', 'rep', 'missing_climb', 'w1', 'missing_climb', 'y', ${NOW})`);
    expect(await purgeDeleted(f.env, NOW)).toEqual({ purged: 1 });
    expect(f.db.prepare("select reporter_id from reports where target_type = 'missing_climb'").all()).toEqual([{ reporter_id: 'rep' }]);
  });
});

