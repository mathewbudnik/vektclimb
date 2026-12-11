import { describe, expect, it } from 'vitest';
import { LayerStateSchema, TerritorySchema, TerritoryStateSchema, BountySchema, GymPayloadSchema, GymWallSchema, LeagueBoardSchema, LogResponseSchema, LogSendSchema, LOG_REJECT_REASONS, TriesBodySchema, ProjectBodySchema, ProjectRowSchema, MeSchema, BodySizeSchema, BODY_LIMITS, ChecklistSchema, ClimberProfileSchema, RatingBodySchema, ClimbRatingSchema, RATING_MIN_VOTES, ReportSchema, AdminReportsSchema, REPORT_TARGETS, SOCIAL_KINDS, SOCIAL_PREF, INBOX_KINDS } from './api';
import { EditAscentSchema } from './tags';

const wall = {
  id: 'w1',
  name: 'Zone 1',
  regionId: null,
  polyline: [[0, 0], [1, 1]],
  labelAt: null,
  iso: { footprint: '', face: '', cap: '', pins: [], labelAnchor: [0, 0], bbox: [0, 0, 0, 0] },
  prism: { height: 40, faces: [], cap: '', footprint: '', depth: 0 },
  setId: null,
  setStatus: 'stripped',
  setStartedAt: null,
  freshProgress: 0,
  freshTarget: null,
};

describe('GymWallSchema.zone', () => {
  it('defaults to null when absent', () => {
    expect(GymWallSchema.parse(wall).zone).toBeNull();
  });
  it('passes a polygon through unchanged', () => {
    const zone = [[0, 0], [10, 0], [10, 10]];
    expect(GymWallSchema.parse({ ...wall, zone }).zone).toEqual(zone);
  });
});

describe('old payloads', () => {
  it('an old payload without floorLines/parts parses with defaults', () => {
    const old = {
      gym: { slug: 'sst', name: 'SST', config: { tierBands: [], atTierPoints: 100 } },
      walls: [wall],
      climbs: [],
    };
    const p = GymPayloadSchema.parse(old);
    expect(p.gym.floorLines).toEqual([]);
    expect(p.walls[0]!.parts).toBeNull();
  });
  it('a payload without pads parses with pads undefined', () => {
    const p = GymPayloadSchema.parse({ gym: { slug: 'sst', name: 'SST', config: { tierBands: [] } }, walls: [], climbs: [] });
    expect(p.gym.pads).toBeUndefined();
  });
  it('passes a gym pad through unchanged', () => {
    const pads = { 'sst-r1': { outline: [[0, 0], [4, 0], [4, 4]], lips: [[[0, 0], [4, 0]]], exterior: [[[0, 0], [4, 0], [4, 4]]] } };
    const p = GymPayloadSchema.parse({ gym: { slug: 'sst', name: 'SST', config: { tierBands: [] }, pads }, walls: [], climbs: [] });
    expect(p.gym.pads).toEqual(pads);
  });
  it('a config without atTierPoints parses to 100', () => {
    const p = GymPayloadSchema.parse({ gym: { slug: 'sst', name: 'SST', config: { tierBands: [] } }, walls: [], climbs: [] });
    expect(p.gym.config.atTierPoints).toBe(100);
  });
  it('passes floorLines and parts through', () => {
    const parts = [
      { kind: 'block', poly: [[0, 0], [1, 0], [1, 1]] },
      { kind: 'rib', line: [[0, 0], [2, 2]] },
    ];
    const floorLines = [[[0, 0], [5, 5]]];
    const p = GymPayloadSchema.parse({
      gym: { slug: 'sst', name: 'SST', floorLines, config: { tierBands: [], atTierPoints: 100 } },
      walls: [{ ...wall, parts }],
      climbs: [],
    });
    expect(p.gym.floorLines).toEqual(floorLines);
    expect(p.walls[0]!.parts).toEqual(parts);
  });
});

describe('league', () => {
  const grade = { consistent: 6, hardest: 7 };
  const me = { id: 'u1', displayName: 'Mat', birthYear: 1990, profileComplete: true, tier: { tier: 'PRIME', provisional: false }, kaya: { linked: false }, crewId: null };
  it('parses a league board and a me with grade', () => {
    const board = {
      gym: 'sst', week: 'this', floor: 2, floors: ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Spectre', 'Jade', 'Terranova', 'Alphane'], up: 10, down: 7, endsAt: 1,
      rows: [
        { rank: 1, userId: 'u2', displayName: 'Sam', grade, sends: 4, veks: 40, result: null },
        { rank: 2, userId: 'u1', displayName: 'Mat', grade: { consistent: null, hardest: null }, sends: 1, veks: 10, result: null },
      ],
      me: { floor: 2, maxFloor: 2, rank: 2 }, lastResult: null,
    };
    expect(LeagueBoardSchema.safeParse(board).success).toBe(true);
    expect(MeSchema.safeParse({ ...me, grade }).success).toBe(true);
    expect(MeSchema.safeParse(me).success).toBe(false);
  });

  it('a me without push gets the default switches and no devices', () => {
    expect(MeSchema.parse({ ...me, grade }).push).toEqual({ wallTaken: true, newSet: true, league: true, crewSend: false, quiet: true, comment: true, reply: true, respect: true, follow: true, friendGrade: true, devices: 0 });
  });

  it('a push object with only the old five keys fills the five social switches as on', () => {
    const old = { wallTaken: false, newSet: true, league: true, crewSend: true, quiet: false, devices: 2 };
    expect(MeSchema.parse({ ...me, grade, push: old }).push).toEqual({ ...old, comment: true, reply: true, respect: true, follow: true, friendGrade: true });
  });

  it('SOCIAL_PREF maps each social kind to its switch', () => {
    expect(SOCIAL_KINDS).toEqual(['comment', 'reply', 'respect', 'follow', 'friend_grade']);
    expect(SOCIAL_PREF).toEqual({ comment: 'comment', reply: 'reply', respect: 'respect', follow: 'follow', friend_grade: 'friendGrade' });
    for (const k of SOCIAL_KINDS) expect(INBOX_KINDS).toContain(k);
  });
});

describe('bounties', () => {
  const sealed = { id: 'g:1:CORE:c2', tier: 'CORE', kind: 'climb', wallId: 'w1', climbId: 'c1', sealed: true, rewardXp: null, shareXp: 10, fullTaken: false, youClaimed: null };
  const gymBase = { gym: { slug: 'sst', name: 'SST', config: { tierBands: [] } }, walls: [], climbs: [] };

  it('a sealed bounty parses with rewardXp null', () => {
    expect(BountySchema.parse(sealed).rewardXp).toBeNull();
    expect(GymPayloadSchema.parse({ ...gymBase, bounties: [sealed] }).bounties).toHaveLength(1);
  });
  it('an old payload without bounties still parses', () => {
    expect(GymPayloadSchema.parse(gymBase).bounties).toBeUndefined();
  });
  it('rejects an unknown bounty kind', () => {
    expect(BountySchema.safeParse({ ...sealed, kind: 'lap' }).success).toBe(false);
  });

  const logBase = { accepted: [], rejected: [], tier: { tier: 'CORE', provisional: false } };
  it('a log response parses with and without bounties', () => {
    expect(LogResponseSchema.parse(logBase).bounties).toBeUndefined();
    const b = { bountyId: 'g:1:CORE:c1', clientId: 'x', kind: 'full', xp: 50, sealed: false };
    expect(LogResponseSchema.parse({ ...logBase, bounties: [b] }).bounties).toEqual([b]);
  });
});

describe('crew map', () => {
  it('a territory payload without crewMap still parses', () => {
    const t = TerritoryStateSchema.parse({ territory: [], sides: { u1: { name: 'Ada', crew: false } } });
    expect(t.crewMap).toBeUndefined();
  });
});

describe('layers and territory carry no tier', () => {
  it('parses a layer with and without tier', () => {
    const base = { key: 'A', unit: 'A', unitKind: 'wall', holder: null, heldPct: 0, contested: false, fading: false, standings: [] };
    expect(LayerStateSchema.parse(base).key).toBe('A');
    expect(LayerStateSchema.parse({ ...base, key: 'A:CORE', tier: 'CORE' }).unit).toBe('A');
  });
  it('parses territory without tier', () => {
    expect(TerritorySchema.parse({ areas: [], gym: { holder: null, counts: {}, endsAt: 0 } }).areas).toEqual([]);
  });
});

describe('projects and tries schemas', () => {
  const send = { clientId: '7d1c1c0e-3a52-4f3e-9c55-2a1a5b0f8c11', climbId: 'c1', isFlash: false, isRepeat: false, tappedAt: 1, geo: null };
  it('LogSendSchema takes a send with or without tries, and rejects negative tries', () => {
    expect(LogSendSchema.safeParse(send).success).toBe(true);
    expect(LogSendSchema.parse({ ...send, tries: 5 }).tries).toBe(5);
    expect(LogSendSchema.safeParse({ ...send, tries: -1 }).success).toBe(false);
  });
  it('LogSendSchema takes an optional YYYY-MM-DD day and rejects other shapes', () => {
    expect(LogSendSchema.parse({ ...send, day: '2026-11-15' }).day).toBe('2026-11-15');
    expect(LogSendSchema.parse(send).day).toBeUndefined();
    for (const bad of ['not-a-date', '2026-1-5', '20261115', '2026-11-15T00:00', '']) {
      expect(LogSendSchema.safeParse({ ...send, day: bad }).success).toBe(false);
    }
  });
  it('bad_day is a reject reason', () => {
    expect(LOG_REJECT_REASONS).toContain('bad_day');
  });
  it('TriesBodySchema only takes +1 or -1', () => {
    expect(TriesBodySchema.safeParse({ delta: 1 }).success).toBe(true);
    expect(TriesBodySchema.safeParse({ delta: -1 }).success).toBe(true);
    expect(TriesBodySchema.safeParse({ delta: 2 }).success).toBe(false);
  });
  it('TriesBodySchema takes an optional tap time in ms', () => {
    expect(TriesBodySchema.safeParse({ delta: 1, at: 1_765_000_000_000 }).data).toEqual({ delta: 1, at: 1_765_000_000_000 });
    expect(TriesBodySchema.safeParse({ delta: 1, at: -1 }).success).toBe(false);
    expect(TriesBodySchema.safeParse({ delta: 1, at: 1.5 }).success).toBe(false);
  });
  it('ProjectBodySchema wants a boolean', () => {
    expect(ProjectBodySchema.safeParse({ on: true }).success).toBe(true);
    expect(ProjectBodySchema.safeParse({ on: 1 }).success).toBe(false);
  });
  it('ProjectRowSchema checks the gym slug', () => {
    const row = { climbId: 'c1', gym: 'sst', wallId: 'w1', wall: 'Zone 1', grade: 'V4', hold: 'Purple', holdColor: '#7f0f7e', setStartedAt: null, tries: 3, sentOnTry: null, sentAt: null, createdAt: 1 };
    expect(ProjectRowSchema.safeParse(row).success).toBe(true);
    expect(ProjectRowSchema.safeParse({ ...row, gym: 'nope' }).success).toBe(false);
  });
});

describe('EditAscentSchema', () => {
  it('takes a day, a note or both; trims the note; an empty note is a clear', () => {
    expect(EditAscentSchema.parse({ day: '2026-11-15' })).toEqual({ day: '2026-11-15' });
    expect(EditAscentSchema.parse({ note: '  beta  ' })).toEqual({ note: 'beta' });
    expect(EditAscentSchema.parse({ note: '' })).toEqual({ note: '' });
    expect(EditAscentSchema.parse({ day: '2026-11-15', note: 'x' })).toEqual({ day: '2026-11-15', note: 'x' });
  });

  it('refuses an empty body, a malformed day and a note over 500', () => {
    expect(EditAscentSchema.safeParse({}).success).toBe(false);
    expect(EditAscentSchema.safeParse({ day: '15 Nov' }).success).toBe(false);
    expect(EditAscentSchema.safeParse({ day: '2026-1-5' }).success).toBe(false);
    expect(EditAscentSchema.safeParse({ note: 'x'.repeat(501) }).success).toBe(false);
    expect(EditAscentSchema.safeParse({ note: 'x'.repeat(500) }).success).toBe(true);
  });
});

describe('ratings schemas', () => {
  it('RatingBodySchema takes 1 to 5 stars or null, and -1, 0, 1 or null; a part may be left out but not both', () => {
    expect(RatingBodySchema.parse({ stars: 5, gradeVote: -1 })).toEqual({ stars: 5, gradeVote: -1 });
    expect(RatingBodySchema.parse({ stars: null, gradeVote: null })).toEqual({ stars: null, gradeVote: null });
    expect(RatingBodySchema.parse({ stars: 3 })).toEqual({ stars: 3 });
    expect(RatingBodySchema.parse({ gradeVote: 0 })).toEqual({ gradeVote: 0 });
    expect(RatingBodySchema.parse({ gradeVote: null })).toEqual({ gradeVote: null });
    for (const bad of [{}, { stars: 0 }, { stars: 6 }, { stars: 2.5 }, { gradeVote: 2 }, { stars: '3' }, { stars: undefined }]) {
      expect(RatingBodySchema.safeParse(bad).success).toBe(false);
    }
  });

  it('ClimbRatingSchema carries the crowd only as nullable parts, with how many others are still needed and never a vote count', () => {
    expect(RATING_MIN_VOTES).toBe(3);
    const base = { canRate: true, canVoteGrade: true, mine: null, stars: null, grade: null };
    expect(ClimbRatingSchema.parse(base)).toEqual(base);
    const full = { ...base, mine: { stars: 4, gradeVote: null }, stars: { average: 4.3, othersNeeded: 0 }, grade: { softer: null, asSet: null, harder: null, othersNeeded: 2 } };
    expect(ClimbRatingSchema.parse(full)).toEqual(full);
    expect(ClimbRatingSchema.safeParse({ ...base, canRate: undefined }).success).toBe(false);
    expect(ClimbRatingSchema.safeParse({ ...base, stars: { average: 3 } }).success).toBe(false);
    expect(ClimbRatingSchema.parse({ ...base, stars: { average: null, othersNeeded: 1, votes: 2 } }).stars).toEqual({ average: null, othersNeeded: 1 });
  });
});

describe('ReportSchema and climb comments', () => {
  it('accepts a climb comment with a person reason and refuses a climb reason', () => {
    expect(REPORT_TARGETS).toContain('climb_comment');
    expect(ReportSchema.safeParse({ targetType: 'climb_comment', targetId: 'k1', reason: 'harassment' }).success).toBe(true);
    expect(ReportSchema.safeParse({ targetType: 'climb_comment', targetId: 'k1', reason: 'loose_hold' }).success).toBe(false);
  });
});

describe('climber page schemas (K10)', () => {
  const pyr = { sends: 0, flashes: 0, hardest: null, rows: [] };
  const base = { userId: 'u1', name: 'Bo', own: false, privateAccount: false, followable: true, following: false };
  const climbing = { hardest: 5, hardestFlash: null, pyramid: { d30: pyr, d90: pyr, all: pyr }, sessions: [{ id: 'u1:sst:2026-11-18', gym: 'sst', day: '2026-11-18', sends: 2, flashes: 0, hardest: 'V5' }] };

  it('MeSchema without privateAccount parses to false', () => {
    const me = { id: 'u1', displayName: 'Mat', birthYear: 1990, profileComplete: true, tier: { tier: 'PRIME', provisional: false }, kaya: { linked: false }, crewId: null, grade: { consistent: 6, hardest: 7 } };
    expect(MeSchema.parse(me).privateAccount).toBe(false);
    expect(MeSchema.parse({ ...me, privateAccount: true }).privateAccount).toBe(true);
  });

  it('parses a private body (climbing null) and a shown one', () => {
    expect(ClimberProfileSchema.parse({ ...base, privateAccount: true, climbing: null }).climbing).toBeNull();
    expect(ClimberProfileSchema.parse({ ...base, climbing }).climbing?.sessions).toHaveLength(1);
  });

  it('strips an unknown extra key instead of rejecting', () => {
    const parsed = ClimberProfileSchema.parse({ ...base, climbing, followers: 12 });
    expect(parsed).not.toHaveProperty('followers');
  });
});

describe('ReportSchema and lists', () => {
  it('accepts a list with a person reason and refuses a climb reason', () => {
    expect(REPORT_TARGETS).toContain('list');
    expect(ReportSchema.safeParse({ targetType: 'list', targetId: 'l1', reason: 'spam' }).success).toBe(true);
    expect(ReportSchema.safeParse({ targetType: 'list', targetId: 'l1', reason: 'loose_hold' }).success).toBe(false);
  });
});

describe('ReportSchema and spray lists', () => {
  it('accepts a spray list with a person reason and refuses a climb reason', () => {
    expect(REPORT_TARGETS).toContain('spray_list');
    expect(ReportSchema.safeParse({ targetType: 'spray_list', targetId: 'l1', reason: 'spam' }).success).toBe(true);
    expect(ReportSchema.safeParse({ targetType: 'spray_list', targetId: 'l1', reason: 'loose_hold' }).success).toBe(false);
  });
});

describe('ReportSchema and gym posts', () => {
  it('accepts a gym post with a person reason and refuses a climb reason', () => {
    expect(REPORT_TARGETS).toContain('gym_post');
    expect(ReportSchema.safeParse({ targetType: 'gym_post', targetId: 'g1', reason: 'spam' }).success).toBe(true);
    expect(ReportSchema.safeParse({ targetType: 'gym_post', targetId: 'g1', reason: 'loose_hold' }).success).toBe(false);
  });
});

describe('first run and body size (K22)', () => {
  it('BodySizeSchema accepts in-range whole centimetres and null', () => {
    expect(BODY_LIMITS).toEqual({ height: { min: 100, max: 250 }, reach: { min: 100, max: 280 } });
    for (const v of [{ heightCm: 100, reachCm: 280 }, { heightCm: 250, reachCm: null }, { heightCm: null, reachCm: null }]) {
      expect(BodySizeSchema.safeParse(v).success).toBe(true);
    }
  });

  it('BodySizeSchema refuses wrong units, types, a missing key and an extra key', () => {
    const bad: unknown[] = [6, 99, 251, -5, 180.5, '180', 1e9, true, Infinity];
    for (const h of bad) expect(BodySizeSchema.safeParse({ heightCm: h, reachCm: null }).success, String(h)).toBe(false);
    expect(BodySizeSchema.safeParse({ heightCm: 180, reachCm: 281 }).success).toBe(false);
    expect(BodySizeSchema.safeParse({ heightCm: 180 }).success).toBe(false);
    expect(BodySizeSchema.safeParse({ reachCm: 180 }).success).toBe(false);
    expect(BodySizeSchema.safeParse({ heightCm: 180, reachCm: 180, public: true }).success).toBe(false);
  });

  it('MeSchema without body parses to nulls, and keeps one that is sent', () => {
    const me = { id: 'u1', displayName: 'Mat', birthYear: 1990, profileComplete: true, tier: { tier: 'PRIME', provisional: false }, kaya: { linked: false }, crewId: null, grade: { consistent: 6, hardest: 7 } };
    expect(MeSchema.parse(me).body).toEqual({ heightCm: null, reachCm: null });
    expect(MeSchema.parse({ ...me, body: { heightCm: 187, reachCm: 239 } }).body).toEqual({ heightCm: 187, reachCm: 239 });
  });

  it('ChecklistSchema parses the route shape', () => {
    const c = { show: true, done: { notifications: false, follow: true, climb: false, invite: false } };
    expect(ChecklistSchema.parse(c)).toEqual(c);
    expect(ChecklistSchema.safeParse({ show: true }).success).toBe(false);
  });
});

describe('missing climb reports (K23)', () => {
  it('is a report target and a reason, but ReportSchema (the generic door) refuses it', () => {
    expect(REPORT_TARGETS).toContain('missing_climb');
    expect(ReportSchema.safeParse({ targetType: 'missing_climb', targetId: 'w1', reason: 'missing_climb' }).success).toBe(false);
    expect(ReportSchema.safeParse({ targetType: 'missing_climb', targetId: 'w1', reason: 'other' }).success).toBe(false);
  });
  it('AdminReportsSchema accepts a missing climb item', () => {
    const item = { targetType: 'missing_climb', targetId: 'w1', label: 'The Arch, SST', held: false, reports: [{ reason: 'missing_climb', note: 'Orange V4', at: 1 }] };
    expect(AdminReportsSchema.safeParse({ items: [item] }).success).toBe(true);
  });
});
