// VEKT D1 schema (spec §7.1). Timestamps are integer epoch milliseconds.
// Booleans are integers (0/1). Ids are text.
//
// The player table is `players`, keyed by the Better Auth user id. Better Auth
// owns its own `user`/`session`/`account`/`verification` tables (added later),
// so VEKT never collides with them.
//
// Migrations in ../../migrations are hand-written and are the truth; this file is not kept in step with them
// (some tables are missing here). Do not run drizzle-kit generate (`npm run db:generate`) against it.
import { sql } from 'drizzle-orm';
import { check, index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

const bool = (name: string) => integer(name, { mode: 'boolean' });
const now = sql`(CAST(unixepoch('subsec') * 1000 AS INTEGER))`;

// ---------- gym entities (rebuilt by the snapshot importer / sync) ----------

export const gyms = sqliteTable('gyms', {
  id: text('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  sourceSlug: text('source_slug'),
  address: text('address'),
  timezone: text('timezone').notNull(),
  lat: real('lat').notNull(),
  lng: real('lng').notNull(),
  openHoursJson: text('open_hours_json').notNull(),
  configJson: text('config_json').notNull(),
  floorLinesJson: text('floor_lines_json'),
  padsJson: text('pads_json'), // traced pad floors per region (0023)
  rebuildDueAt: integer('rebuild_due_at'), // set by the purge until the territory rebuilds without the purged sends (0017)
});

export const regions = sqliteTable(
  'regions',
  {
    id: text('id').primaryKey(),
    gymId: text('gym_id').notNull().references(() => gyms.id),
    name: text('name').notNull(),
    wallIdsJson: text('wall_ids_json').notNull(),
    override: bool('override').notNull().default(false),
  },
  (t) => [index('regions_gym_idx').on(t.gymId)],
);

export const walls = sqliteTable(
  'walls',
  {
    id: text('id').primaryKey(),
    gymId: text('gym_id').notNull().references(() => gyms.id),
    sourceId: text('source_id'),
    name: text('name').notNull(),
    kind: text('kind', { enum: ['boulder'] }).notNull().default('boulder'),
    polylineJson: text('polyline_json').notNull(),
    labelAtJson: text('label_at_json'),
    zoneJson: text('zone_json'),
    partsJson: text('parts_json'),
    isoGeometryJson: text('iso_geometry_json').notNull(),
    regionId: text('region_id').references(() => regions.id),
    displayOrder: integer('display_order').notNull(),
  },
  (t) => [uniqueIndex('walls_gym_source_uq').on(t.gymId, t.sourceId)],
);

export const sets = sqliteTable(
  'sets',
  {
    id: text('id').primaryKey(),
    wallId: text('wall_id').notNull().references(() => walls.id),
    sourceSetId: text('source_set_id'),
    sourceSetDate: integer('source_set_date'),
    status: text('status', { enum: ['fresh', 'turf', 'archived'] }).notNull(),
    freshTarget: integer('fresh_target'),
    freshProgress: integer('fresh_progress').notNull().default(0),
    startedAt: integer('started_at').notNull(),
    turfStartedAt: integer('turf_started_at'), // set when the fresh set flips to turf; null for legacy rows (use started_at)
    endedAt: integer('ended_at'),
  },
  (t) => [index('sets_wall_idx').on(t.wallId, t.status)],
);

export const climbs = sqliteTable(
  'climbs',
  {
    id: text('id').primaryKey(),
    setId: text('set_id').notNull().references(() => sets.id),
    sourceId: text('source_id'),
    spatialIndex: integer('spatial_index').notNull(),
    pinX: real('pin_x').notNull(),
    pinY: real('pin_y').notNull(),
    gradeLabel: text('grade_label').notNull(),
    gradeNumeric: integer('grade_numeric'),
    gradeSource: text('grade_source', { enum: ['setter', 'consensus'] }),
    holdColor: text('hold_color').notNull(),
    holdColor2: text('hold_color2'),
    setAt: integer('set_at'),
    styleTagsJson: text('style_tags_json').notNull().default('[]'),
    isFeature: bool('is_feature').notNull().default(false),
    faUserId: text('fa_user_id').references(() => players.id),
    faName: text('fa_name'),
    faAt: integer('fa_at'),
    kayaAscentTotal: integer('kaya_ascent_total'),
    removedAt: integer('removed_at'), // set when the climb leaves Plastic; ledger rows keep pointing here
    consensusGrade: integer('consensus_grade'), // scouts' median grade, null until locked
    consensusStylesJson: text('consensus_styles_json'),
    scoutLockedAt: integer('scout_locked_at'),
  },
  (t) => [index('climbs_set_idx').on(t.setId), index('climbs_source_idx').on(t.sourceId)],
);

export const climbScouts = sqliteTable(
  'climb_scouts',
  {
    id: text('id').primaryKey(),
    climbId: text('climb_id').notNull().references(() => climbs.id),
    userId: text('user_id').notNull().references(() => players.id),
    ascentId: text('ascent_id').notNull().references(() => ascents.id),
    gradeOffset: integer('grade_offset'), // -1 softer, 0 as set, 1 harder, null skipped
    stylesJson: text('styles_json').notNull().default('[]'),
    at: integer('at').notNull(),
  },
  (t) => [
    uniqueIndex('climb_scouts_climb_user_uq').on(t.climbId, t.userId), index('climb_scouts_user_idx').on(t.userId),
    check('climb_scouts_offset_ck', sql`grade_offset IS NULL OR grade_offset IN (-1, 0, 1)`),
  ],
);

// ---------- players ----------

export const players = sqliteTable('players', {
  id: text('id').primaryKey(), // = Better Auth user id
  displayName: text('display_name').notNull(),
  birthYear: integer('birth_year'),
  isDemo: bool('is_demo').notNull().default(false),
  createdAt: integer('created_at').notNull().default(now),
  inboxSeenAt: integer('inbox_seen_at'), // the notifications inbox was last opened; null = never
  homeGymId: text('home_gym_id'), // the gym the player said they climb at; null = not asked yet
  showName: bool('show_name').notNull().default(true), // false = others see "Climber" instead of the display name
  privateAccount: integer('private_account').notNull().default(0), // 1 = sessions, milestones, lists and the climber page show only to crew and earlier followers; new follows from crew only (0064)
  deletedAt: integer('deleted_at'), // null = active
  suspendedUntil: integer('suspended_until'), // null = not suspended
  nameReset: bool('name_reset').notNull().default(false), // the owner removed their name; ask for a new one
  ink: text('ink'), // the player's personal map colour (an InkId); null = no pick yet (0020)
  purgeFailedAt: integer('purge_failed_at'), // the last purge attempt failed; retried after the others (0017)
  // Push switches (0019): which pushes the player wants, and quiet hours.
  pushWallTaken: bool('push_wall_taken').notNull().default(true),
  pushNewSet: bool('push_new_set').notNull().default(true),
  pushLeague: bool('push_league').notNull().default(true),
  pushCrewSend: bool('push_crew_send').notNull().default(false),
  pushQuiet: bool('push_quiet').notNull().default(true),
  // Social switches (0062): each also hides its kind from the inbox. All on by default.
  pushComment: bool('push_comment').notNull().default(true),
  pushReply: bool('push_reply').notNull().default(true),
  pushRespect: bool('push_respect').notNull().default(true),
  pushFollow: bool('push_follow').notNull().default(true),
  pushFriendGrade: bool('push_friend_grade').notNull().default(true),
  pushBaselineAt: integer('push_baseline_at'), // null = not baselined yet, so nothing old gets pushed
  // Terms (0022): the TERMS_VERSION the player agreed to, and when; null = not yet.
  termsVersion: text('terms_version'),
  termsAcceptedAt: integer('terms_accepted_at'),
  // Game characters (0025): computer-run rivals, always labelled. Never paid, never in the league.
  isCharacter: bool('is_character').notNull().default(false),
  // First run and body size (0071, K22): the invite was shared, the setup list was hidden, optional size in whole cm (own eyes only).
  invitedAt: integer('invited_at'),
  checklistHiddenAt: integer('checklist_hidden_at'),
  // The CHECKs on height_cm (100-250) and reach_cm (100-280) live in migration 0071; a table rebuild must keep them.
  heightCm: integer('height_cm'), // 100-250
  reachCm: integer('reach_cm'), // arm span, 100-280
});

// Sends by game characters (0025). Apart from `ascents` on purpose: that ledger feeds first ascents, grade
// badges and send counts. Only GymRoom reads this, when it scores.
export const characterSends = sqliteTable(
  'character_sends',
  {
    id: text('id').primaryKey(),
    characterId: text('character_id').notNull().references(() => players.id),
    gymId: text('gym_id').notNull(),
    wallId: text('wall_id').notNull(),
    setId: text('set_id').notNull(),
    climbId: text('climb_id').notNull(),
    tier: text('tier', { enum: ['BASE', 'CORE', 'PRIME', 'APEX'] }).notNull(),
    effectiveAt: integer('effective_at').notNull(),
  },
  (t) => [index('character_sends_gym_idx').on(t.gymId), uniqueIndex('character_sends_unique').on(t.characterId, t.climbId, t.setId)],
);

export const playerTiers = sqliteTable(
  'player_tiers',
  {
    userId: text('user_id').notNull().references(() => players.id),
    gymId: text('gym_id').notNull().references(() => gyms.id),
    tier: text('tier', { enum: ['BASE', 'CORE', 'PRIME', 'APEX'] }).notNull(),
    provisional: bool('provisional').notNull().default(true),
    promotedAt: integer('promoted_at'),
  },
  (t) => [primaryKey({ columns: [t.userId, t.gymId] })],
);

/** One row per player, gym and local calendar day spent at the gym while it was open (0024). Holds no position. */
export const visits = sqliteTable(
  'visits',
  {
    userId: text('user_id').notNull(),
    gymId: text('gym_id').notNull(),
    localDay: text('local_day').notNull(),
    firstSeen: integer('first_seen').notNull(),
    lastSeen: integer('last_seen').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.gymId, t.localDay] })],
);

/** One row per player and climb: the skill they tagged after a send in each strand (0027). Last write wins. */
export const climbTags = sqliteTable(
  'climb_tags',
  {
    userId: text('user_id').notNull(),
    climbId: text('climb_id').notNull(),
    terrain: text('terrain'),
    hold: text('hold'),
    movement: text('movement'),
    at: integer('at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.climbId] }), index('climb_tags_climb_idx').on(t.climbId)],
);

/** One row per player and climb: stars and a grade feel (-1 softer, 0 as set, 1 harder), either may be null (0060). */
export const climbRatings = sqliteTable(
  'climb_ratings',
  {
    userId: text('user_id').notNull(),
    climbId: text('climb_id').notNull(),
    stars: integer('stars'),
    gradeVote: integer('grade_vote'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.climbId] }),
    index('climb_ratings_climb_idx').on(t.climbId),
    index('climb_ratings_user_idx').on(t.userId, t.updatedAt),
  ],
);

/** Tries a player counted on a climb, one row per climb and gym-local day (0028). */
export const climbTries = sqliteTable(
  'climb_tries',
  {
    userId: text('user_id').notNull(),
    climbId: text('climb_id').notNull(),
    gymId: text('gym_id').notNull(),
    day: text('day').notNull(),
    tries: integer('tries').notNull().default(0),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.climbId, t.day] }), index('climb_tries_user_gym_day_idx').on(t.userId, t.gymId, t.day)],
);

/** Client ids of tries already counted (0084), so a replayed + Try or Undo counts once. */
export const tryRequests = sqliteTable(
  'try_requests',
  {
    userId: text('user_id').notNull(),
    clientId: text('client_id').notNull(),
    at: integer('at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.clientId] })],
);

/** Climbs a player marked to work on (0028). */
export const projects = sqliteTable(
  'projects',
  {
    userId: text('user_id').notNull(),
    climbId: text('climb_id').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.climbId] })],
);

// ---------- ledgers (append-only; only `ascents.hold_until` clears by time) ----------
// Triggers (migrations/0002_ledger_guards.sql) abort UPDATE/DELETE on xp_ledger and
// bank_events, and DELETE on ascents.

export const ascents = sqliteTable(
  'ascents',
  {
    id: text('id').primaryKey(),
    clientId: text('client_id').notNull().unique(),
    userId: text('user_id').notNull().references(() => players.id),
    climbId: text('climb_id').notNull().references(() => climbs.id),
    setId: text('set_id').notNull().references(() => sets.id),
    wallId: text('wall_id').notNull().references(() => walls.id),
    gymId: text('gym_id').notNull().references(() => gyms.id),
    source: text('source', { enum: ['vekt', 'kaya'] }).notNull(),
    isFlash: bool('is_flash').notNull().default(false),
    isRepeat: bool('is_repeat').notNull().default(false),
    tierAtSend: text('tier_at_send', { enum: ['BASE', 'CORE', 'PRIME', 'APEX'] }).notNull(),
    levelAtSend: integer('level_at_send'), // 0086: the climber's V grade then; null on older sends
    loggedAt: integer('logged_at').notNull(),
    effectiveAt: integer('effective_at').notNull(),
    geoStatus: text('geo_status', { enum: ['verified', 'unverified', 'none'] }).notNull(),
    geoJson: text('geo_json'),
    holdUntil: integer('hold_until'),
    countsForTerritory: bool('counts_for_territory').notNull(),
    reason: text('reason'),
    triesBefore: integer('tries_before'),
    note: text('note'), // 0058: the climber's private note on the send; UPDATE is allowed on it
  },
  (t) => [
    index('ascents_gym_set_idx').on(t.gymId, t.setId),
    index('ascents_user_idx').on(t.userId, t.effectiveAt),
    index('ascents_climb_idx').on(t.climbId),
    index('ascents_user_climb_idx').on(t.userId, t.climbId), // Classics and REPEAT_LIVE read a player's sends of one climb
    index('ascents_set_user_idx').on(t.setId, t.userId),
    index('ascents_user_logged_idx').on(t.userId, t.loggedAt), // hourly send cap
    index('ascents_gym_logged_idx').on(t.gymId, t.loggedAt), // the feed's window at one gym
    index('ascents_hold_idx').on(t.gymId, t.holdUntil).where(sql`${t.holdUntil} IS NOT NULL`), // 0085: the gym room's alarm finds holds coming due
  ],
);

/** 0059: a deleted send. The ascents row stays (append-only, and its client_id keeps a replayed log a no-op). */
export const ascentVoids = sqliteTable(
  'ascent_voids',
  {
    ascentId: text('ascent_id').primaryKey(),
    userId: text('user_id').notNull(),
    clientId: text('client_id').notNull(),
    voidedAt: integer('voided_at').notNull(),
  },
  (t) => [index('ascent_voids_user_idx').on(t.userId, t.voidedAt)],
);

/** 0072 (K24): one row per committed CSV import. Its rows also count against the hourly import limit. */
export const logbookImports = sqliteTable(
  'logbook_imports',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    createdAt: integer('created_at').notNull(),
    rowsAdded: integer('rows_added').notNull().default(0),
    rowsSkipped: integer('rows_skipped').notNull().default(0),
    removedAt: integer('removed_at'),
  },
  (t) => [index('logbook_imports_user_idx').on(t.userId, t.createdAt)],
);

/** 0072 (K24): a climb logged before VEKT. Never an ascent: only the pyramid and the sessions list read it. */
export const importedSends = sqliteTable(
  'imported_sends',
  {
    id: text('id').primaryKey(),
    importId: text('import_id').notNull(),
    userId: text('user_id').notNull(),
    day: text('day').notNull(),
    at: integer('at').notNull(),
    gradeLabel: text('grade_label').notNull(),
    gradeNumeric: integer('grade_numeric').notNull(),
    flash: integer('flash').notNull(),
    stars: integer('stars'),
    note: text('note'),
    rowKey: text('row_key').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [
    uniqueIndex('imported_sends_key').on(t.userId, t.rowKey),
    index('imported_sends_user_at').on(t.userId, t.at),
    index('imported_sends_import').on(t.importId),
    check('imported_sends_grade_ck', sql`grade_numeric BETWEEN 0 AND 17`),
    check('imported_sends_flash_ck', sql`flash IN (0, 1)`),
    check('imported_sends_stars_ck', sql`stars BETWEEN 1 AND 5`),
    check('imported_sends_note_ck', sql`note IS NULL OR length(note) <= 500`),
  ],
);

export const bankEvents = sqliteTable(
  'bank_events',
  {
    id: text('id').primaryKey(),
    setId: text('set_id').notNull().references(() => sets.id),
    tier: text('tier', { enum: ['BASE', 'CORE', 'PRIME', 'APEX'] }).notNull(),
    userId: text('user_id').notNull().references(() => players.id),
    xp: integer('xp').notNull(),
    share: text('share', { enum: ['pool70', 'champ30'] }).notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [index('bank_events_set_idx').on(t.setId), index('bank_events_user_idx').on(t.userId)],
);

export const xpLedger = sqliteTable(
  'xp_ledger',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull().references(() => players.id),
    gymId: text('gym_id').notNull().references(() => gyms.id),
    xp: integer('xp').notNull(),
    kind: text('kind', { enum: ['send', 'bank', 'podium', 'scout', 'scout_accurate', 'bounty', 'hold', 'capture', 'capture_wall'] }).notNull(),
    refId: text('ref_id').notNull(), // ascent id, bank_event id or podium key
    createdAt: integer('created_at').notNull(),
  },
  (t) => [index('xp_ledger_user_idx').on(t.userId), index('xp_ledger_gym_time_idx').on(t.gymId, t.createdAt), index('xp_ledger_ref_idx').on(t.refId, t.kind)],
);

/** A gym's weekly bounties (territory bounties spec). `rewardXp` of a sealed climb bounty is drawn at week open. */
export const bounties = sqliteTable(
  'bounties',
  {
    id: text('id').primaryKey(), // {gymId}:{weekStart}:{tier}:{slot}
    gymId: text('gym_id').notNull().references(() => gyms.id),
    weekStart: integer('week_start').notNull(),
    tier: text('tier', { enum: ['BASE', 'CORE', 'PRIME', 'APEX'] }).notNull(),
    kind: text('kind', { enum: ['hold', 'climb'] }).notNull(),
    slot: text('slot', { enum: ['h1', 'h2', 'c1', 'c2'] }).notNull(),
    wallId: text('wall_id').notNull(),
    climbId: text('climb_id'),
    sealed: bool('sealed').notNull().default(false),
    rewardXp: integer('reward_xp').notNull(),
    shareXp: integer('share_xp').notNull(),
    voidAt: integer('void_at'),
    settledAt: integer('settled_at'),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [index('bounties_gym_week_idx').on(t.gymId, t.weekStart)],
);

// ---------- social / progression ----------

export const banners = sqliteTable(
  'banners',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull().references(() => players.id),
    setId: text('set_id').notNull().references(() => sets.id),
    tier: text('tier', { enum: ['BASE', 'CORE', 'PRIME', 'APEX'] }).notNull(),
    isChampion: bool('is_champion').notNull().default(false),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [index('banners_user_idx').on(t.userId)],
);

export const crews = sqliteTable('crews', {
  id: text('id').primaryKey(),
  gymId: text('gym_id').notNull().references(() => gyms.id),
  name: text('name').notNull(),
  inviteCode: text('invite_code').notNull().unique(),
  createdBy: text('created_by').notNull().references(() => players.id),
  createdAt: integer('created_at').notNull(),
  ink: text('ink'), // the crew's map colour (an InkId); null = no pick yet (0021)
});

export const crewMembers = sqliteTable(
  'crew_members',
  {
    crewId: text('crew_id').notNull().references(() => crews.id),
    userId: text('user_id').notNull().unique().references(() => players.id), // one crew per player
    joinedAt: integer('joined_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.crewId, t.userId] })],
);

/** A crew's goal for one month, YYYY-MM (0087). `goal` follows the crew's size until the month starts, then stays. */
export const crewGoals = sqliteTable(
  'crew_goals',
  {
    crewId: text('crew_id').notNull().references(() => crews.id),
    month: text('month').notNull(),
    pace: integer('pace').notNull(),
    goal: integer('goal').notNull(),
  },
  (t) => [primaryKey({ columns: [t.crewId, t.month] })],
);

/** A paused week of a player's streak, by its Monday (0087). Kept once past, or the run would break on it. */
export const streakPauses = sqliteTable(
  'streak_pauses',
  {
    userId: text('user_id').notNull().references(() => players.id),
    weekStart: text('week_start').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.weekStart] })],
);

export const REACTION_KINDS = ['SEND', 'BURL', 'CLEAN', 'RESPECT'] as const;

export const reactions = sqliteTable(
  'reactions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull().references(() => players.id),
    targetType: text('target_type', { enum: ['ascent', 'banner', 'fa'] }).notNull(),
    targetId: text('target_id').notNull(), // ascent id, banner id, or climb id (FA)
    kind: text('kind', { enum: REACTION_KINDS }).notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [
    uniqueIndex('reactions_uq').on(t.userId, t.targetType, t.targetId, t.kind),
    index('reactions_target_idx').on(t.targetType, t.targetId),
    check('reactions_kind_check', sql`kind IN ('SEND', 'BURL', 'CLEAN', 'RESPECT')`),
  ],
);

// ---------- integrations / ops ----------

export const kayaLinks = sqliteTable('kaya_links', {
  userId: text('user_id').primaryKey().references(() => players.id),
  kayaUsername: text('kaya_username').notNull(),
  kayaUserId: text('kaya_user_id'),
  linkedAt: integer('linked_at'),
  lastSeenAscentId: text('last_seen_ascent_id'),
  status: text('status', { enum: ['pending', 'linked', 'paused', 'unlinked'] }).notNull(),
});

export const syncRuns = sqliteTable('sync_runs', {
  id: text('id').primaryKey(),
  source: text('source', { enum: ['plastic', 'plastic-fixture', 'kaya', 'snapshot'] }).notNull(),
  startedAt: integer('started_at').notNull(),
  ok: bool('ok').notNull(),
  summaryJson: text('summary_json'),
  blobKey: text('blob_key'), // key in the BLOBS KV namespace (spec: r2_key; R2 not enabled)
});

export const events = sqliteTable(
  'events',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    userId: text('user_id'),
    gymId: text('gym_id'),
    propsJson: text('props_json'),
    createdAt: integer('created_at').notNull().default(now),
  },
  (t) => [index('events_name_idx').on(t.name, t.createdAt)],
);

// Seed guard: the snapshot seed inserts count(ascents for the gym) here first, so the
// CHECK aborts the whole seed once any ledger row exists. Always empty.
export const seedGuard = sqliteTable(
  'seed_guard',
  { ascents: integer('ascents').notNull() },
  (t) => [check('seed_only_no_ascents', sql`ascents = 0`)],
);

// ---------- auth (Better Auth core tables; JS keys are the field names Better Auth uses) ----------

const ms = (name: string) => integer(name, { mode: 'timestamp_ms' });

export const user = sqliteTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: bool('email_verified').notNull().default(false),
  image: text('image'),
  createdAt: ms('created_at').notNull(),
  updatedAt: ms('updated_at').notNull(),
});

export const session = sqliteTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: ms('expires_at').notNull(),
    token: text('token').notNull().unique(),
    createdAt: ms('created_at').notNull(),
    updatedAt: ms('updated_at').notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  },
  (t) => [index('session_user_idx').on(t.userId)],
);

export const account = sqliteTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: ms('access_token_expires_at'),
    refreshTokenExpiresAt: ms('refresh_token_expires_at'),
    scope: text('scope'),
    password: text('password'),
    createdAt: ms('created_at').notNull(),
    updatedAt: ms('updated_at').notNull(),
  },
  (t) => [index('account_user_idx').on(t.userId)],
);

export const verification = sqliteTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: ms('expires_at').notNull(),
    createdAt: ms('created_at').notNull(),
    updatedAt: ms('updated_at').notNull(),
  },
  (t) => [index('verification_identifier_idx').on(t.identifier)],
);

// Preview-login attempts, one row per try, for the per-IP rate limit. Rows older than
// the window are pruned on each attempt.
export const previewLoginAttempts = sqliteTable(
  'preview_login_attempts',
  {
    ip: text('ip').notNull(),
    at: integer('at').notNull(),
  },
  (t) => [index('preview_login_attempts_ip_idx').on(t.ip, t.at)],
);

// Emailed-code sends and sign-in attempts, one row each, for the per-email and per-IP limits
// (auth.ts otpRateLimit). Rows older than the window are pruned on each attempt.
export const otpAttempts = sqliteTable(
  'otp_attempts',
  {
    kind: text('kind').notNull(),
    key: text('key').notNull(),
    at: integer('at').notNull(),
  },
  (t) => [index('otp_attempts_kind_key_idx').on(t.kind, t.key, t.at)],
);

// POST /api/log submits, one row per accepted request, for the per-user requests-per-minute
// limit (spec §5.10). Rows older than the window are pruned on each submit.
export const logRequests = sqliteTable(
  'log_requests',
  {
    userId: text('user_id').notNull(),
    at: integer('at').notNull(),
  },
  (t) => [index('log_requests_user_idx').on(t.userId, t.at)],
);

// POST /api/crews and /api/crews/join attempts per player, so invite codes can't be brute-forced.
export const crewAttempts = sqliteTable(
  'crew_attempts',
  {
    userId: text('user_id').notNull(),
    at: integer('at').notNull(),
  },
  (t) => [index('crew_attempts_user_idx').on(t.userId, t.at)],
);

// GET /api/me/export/ascents.csv downloads per player, counted for the hourly limit.
export const exportRequests = sqliteTable(
  'export_requests',
  {
    userId: text('user_id').notNull(),
    at: integer('at').notNull(),
  },
  (t) => [index('export_requests_user_idx').on(t.userId, t.at)],
);

// Counted writes per player and kind, for hourly limits on routes with no ledger of their own (act.ts, 0082).
export const actRequests = sqliteTable(
  'act_requests',
  {
    userId: text('user_id').notNull(),
    kind: text('kind').notNull(),
    at: integer('at').notNull(),
  },
  (t) => [index('act_requests_user_idx').on(t.userId, t.kind, t.at)],
);

// Holder changes, written by the GymRoom when a recompute moves a layer (append-only, trigger in
// migrations/0007_crew_replay.sql). Feeds the since-last-visit replay.
// - held: `userId` took the layer from `prevUserId` (null = it had no holder).
// - lost: `userId` lost the layer to `prevUserId` (null = nobody holds it now).
// - contested: the layer became CONTESTED; one row per player in its standings, `prevUserId` = the holder.
export const layerEvents = sqliteTable(
  'layer_events',
  {
    id: text('id').primaryKey(),
    gymId: text('gym_id').notNull().references(() => gyms.id),
    layerKey: text('layer_key').notNull(),
    unit: text('unit').notNull(),
    unitKind: text('unit_kind', { enum: ['wall', 'region'] }).notNull(),
    tier: text('tier', { enum: ['BASE', 'CORE', 'PRIME', 'APEX'] }).notNull(),
    type: text('type', { enum: ['held', 'lost', 'contested'] }).notNull(),
    userId: text('user_id'), // null once the player is purged (0016)
    prevUserId: text('prev_user_id'),
    at: integer('at').notNull(),
  },
  (t) => [index('layer_events_user_idx').on(t.userId, t.at), index('layer_events_gym_idx').on(t.gymId, t.at)],
);

// Divisions league (spec 2026-11-25): one row per player per gym week. Floors are stored; scores are
// summed live from xp_ledger. `result`, `final_rank` and `final_veks` are written once, when the week closes.
export const leagueMembers = sqliteTable(
  'league_members',
  {
    gymId: text('gym_id').notNull().references(() => gyms.id),
    weekStart: integer('week_start').notNull(),
    userId: text('user_id').notNull(), // no FK: a purged player's finished weeks stay (0016)
    floor: integer('floor').notNull(),
    groupNo: integer('group_no').notNull(),
    result: text('result', { enum: ['up', 'stay', 'down'] }),
    finalRank: integer('final_rank'),
    finalVeks: integer('final_veks'),
    seenAt: integer('seen_at'),
  },
  (t) => [
    primaryKey({ columns: [t.gymId, t.weekStart, t.userId] }),
    index('league_members_group_idx').on(t.gymId, t.weekStart, t.floor, t.groupNo),
    index('league_members_user_idx').on(t.userId, t.weekStart),
  ],
);

// The grade badge as the player last saw it, per gym. The moments slice compares it with the live
// badge to show "First V6" (hardest went up) and "You're a V6 climber" (consistent went up) once.
export const playerGrades = sqliteTable(
  'player_grades',
  {
    userId: text('user_id').notNull().references(() => players.id),
    gymId: text('gym_id').notNull().references(() => gyms.id),
    seenConsistent: integer('seen_consistent'),
    seenHardest: integer('seen_hardest'),
    seenAt: integer('seen_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.gymId] })],
);

// ---------- feed (0027) ----------

/** Who follows whom. Posts are derived from climbing, so this and `session_privacy` are all the feed stores. */
export const follows = sqliteTable(
  'follows',
  {
    followerId: text('follower_id').notNull(),
    followeeId: text('followee_id').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.followerId, t.followeeId] }), index('follows_followee_idx').on(t.followeeId)],
);

/** A climber's choice to keep one session (gym slug + gym-local day) off the feed. */
export const sessionPrivacy = sqliteTable(
  'session_privacy',
  {
    userId: text('user_id').notNull(),
    gymSlug: text('gym_slug').notNull(),
    day: text('day').notNull(),
    private: integer('private').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.gymSlug, t.day] })],
);

/** A comment on one climber's session (owner, gym slug, gym-local day). */
export const sessionComments = sqliteTable(
  'session_comments',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id').notNull(),
    gymSlug: text('gym_slug').notNull(),
    day: text('day').notNull(),
    authorId: text('author_id').notNull(),
    body: text('body').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [
    index('session_comments_session_idx').on(t.ownerId, t.gymSlug, t.day, t.createdAt),
    index('session_comments_author_idx').on(t.authorId, t.createdAt),
  ],
);

/** A staff post on a gym page (K14). A deleted post keeps its row with `body` wiped, so the daily count holds. */
export const gymPosts = sqliteTable(
  'gym_posts',
  {
    id: text('id').primaryKey(),
    gymId: text('gym_id').notNull(),
    authorId: text('author_id').notNull(),
    staffId: text('staff_id'),
    body: text('body').notNull(),
    createdAt: integer('created_at').notNull(),
    deletedAt: integer('deleted_at'),
  },
  (t) => [index('gym_posts_gym_idx').on(t.gymId, t.createdAt), index('gym_posts_author_idx').on(t.authorId)],
);

/** A spray wall (S1): separate from Plastic `walls`, never synced, never in the game. `status` and the angle are checked in the app. */
export const sprayWalls = sqliteTable(
  'spray_walls',
  {
    id: text('id').primaryKey(),
    gymId: text('gym_id').notNull(),
    name: text('name').notNull(),
    angleDeg: integer('angle_deg').notNull(),
    symmetric: integer('symmetric').notNull().default(0),
    status: text('status').notNull().default('draft'),
    currentPhotoId: text('current_photo_id'),
    createdByStaff: text('created_by_staff'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
    publishedAt: integer('published_at'),
    retiredAt: integer('retired_at'),
  },
  (t) => [
    index('spray_walls_gym_idx').on(t.gymId, t.status),
    uniqueIndex('spray_walls_gym_name_uq').on(t.gymId, sql`lower(${t.name})`).where(sql`${t.status} != 'retired'`),
  ],
);

/** One uploaded spray wall photo (S1). `version` is NULL while a draft; a published row is never deleted. Bytes live in BLOBS at `blobKey`. */
export const sprayWallPhotos = sqliteTable(
  'spray_wall_photos',
  {
    id: text('id').primaryKey(),
    wallId: text('wall_id').notNull(),
    gymId: text('gym_id').notNull(),
    version: integer('version'),
    blobKey: text('blob_key').notNull(),
    contentType: text('content_type').notNull(),
    bytes: integer('bytes').notNull(),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    createdByStaff: text('created_by_staff'),
    createdAt: integer('created_at').notNull(),
    publishedAt: integer('published_at'),
    discardedAt: integer('discarded_at'),
    /** Bumped by every hold save (S2); a save names the version it was made against. */
    holdsVersion: integer('holds_version').notNull().default(0),
  },
  (t) => [
    uniqueIndex('spray_wall_photos_version_uq').on(t.wallId, t.version).where(sql`${t.version} IS NOT NULL`),
    index('spray_wall_photos_wall_idx').on(t.wallId, t.createdAt),
    index('spray_wall_photos_gym_idx').on(t.gymId, t.createdAt),
  ],
);

/** One hold on a spray wall photo (S2): `points` is JSON [[x,y],...] in 0..1 of the photo. A deleted hold keeps its row (`removedAt`). */
export const sprayHolds = sqliteTable(
  'spray_holds',
  {
    id: text('id').primaryKey(),
    photoId: text('photo_id').notNull(),
    wallId: text('wall_id').notNull(),
    points: text('points').notNull(),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
    removedAt: integer('removed_at'),
  },
  (t) => [index('spray_holds_photo_idx').on(t.photoId, t.removedAt)],
);

/** One hold save (S2): the hourly limit, the token a save's statements are guarded on, and the staff row that made it (NULL for an owner). */
export const sprayHoldSaves = sqliteTable(
  'spray_hold_saves',
  {
    id: text('id').primaryKey(),
    photoId: text('photo_id').notNull(),
    gymId: text('gym_id').notNull(),
    version: integer('version').notNull(),
    holdCount: integer('hold_count').notNull(),
    createdByStaff: text('created_by_staff'),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [index('spray_hold_saves_gym_idx').on(t.gymId, t.createdAt), index('spray_hold_saves_photo_idx').on(t.photoId, t.createdAt)],
);

/** A problem on a spray wall (S3), set on one photo. `setterId` is NULL after the purge. `status` is checked in the app; rows are soft-deleted. */
export const sprayProblems = sqliteTable(
  'spray_problems',
  {
    id: text('id').primaryKey(),
    wallId: text('wall_id').notNull(),
    gymId: text('gym_id').notNull(),
    photoId: text('photo_id').notNull(),
    setterId: text('setter_id'),
    name: text('name').notNull(),
    grade: integer('grade'),
    footRule: text('foot_rule').notNull(),
    footRuleText: text('foot_rule_text'),
    description: text('description'),
    tags: text('tags').notNull().default('[]'),
    status: text('status').notNull().default('draft'),
    version: integer('version').notNull().default(0),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
    publishedAt: integer('published_at'),
    deletedAt: integer('deleted_at'),
    hiddenAt: integer('hidden_at'),
    hiddenByStaff: text('hidden_by_staff'),
    /** S5: the last log or comment, for the Recent activity sort; NULL reads as `publishedAt`. */
    activityAt: integer('activity_at'),
  },
  (t) => [
    index('spray_problems_photo_idx').on(t.photoId, t.status, t.deletedAt, t.publishedAt),
    index('spray_problems_setter_idx').on(t.setterId, t.wallId, t.status),
    index('spray_problems_wall_idx').on(t.wallId, t.publishedAt),
    // S4 browse sorts: partial on what the list can show (published, not deleted).
    index('spray_problems_browse_new').on(t.photoId, sql`${t.publishedAt} DESC`, sql`${t.id} DESC`).where(sql`${t.status} = 'published' AND ${t.deletedAt} IS NULL`),
    index('spray_problems_browse_easy').on(t.photoId, sql`ifnull(${t.grade}, 18)`, sql`${t.publishedAt} DESC`, sql`${t.id} DESC`).where(sql`${t.status} = 'published' AND ${t.deletedAt} IS NULL`),
    index('spray_problems_browse_hard').on(t.photoId, sql`ifnull(${t.grade}, -1) DESC`, sql`${t.publishedAt} DESC`, sql`${t.id} DESC`).where(sql`${t.status} = 'published' AND ${t.deletedAt} IS NULL`),
    index('spray_problems_browse_activity').on(t.photoId, sql`ifnull(${t.activityAt}, ${t.publishedAt}) DESC`, sql`${t.id} DESC`).where(sql`${t.status} = 'published' AND ${t.deletedAt} IS NULL`),
  ],
);

/** One log of a spray problem (S5): a send, a flash or an attempt. Never an `ascents` row; `voidedAt` is an undo. `day` is the gym-local day. */
export const sprayLogs = sqliteTable(
  'spray_logs',
  {
    id: text('id').primaryKey(),
    clientId: text('client_id').notNull(),
    userId: text('user_id').notNull(),
    problemId: text('problem_id').notNull(),
    wallId: text('wall_id').notNull(),
    gymId: text('gym_id').notNull(),
    result: text('result').notNull(),
    tries: integer('tries'),
    day: text('day').notNull(),
    at: integer('at').notNull(),
    loggedAt: integer('logged_at').notNull(),
    note: text('note'),
    updatedAt: integer('updated_at').notNull(),
    voidedAt: integer('voided_at'),
  },
  (t) => [
    uniqueIndex('spray_logs_client_uq').on(t.clientId),
    index('spray_logs_user_at_idx').on(t.userId, t.at),
    index('spray_logs_user_problem_idx').on(t.userId, t.problemId, t.at),
    index('spray_logs_problem_user_idx').on(t.problemId, t.userId).where(sql`${t.voidedAt} IS NULL AND ${t.result} != 'attempt'`),
    index('spray_logs_problem_at_idx').on(t.problemId, sql`${t.at} DESC`, sql`${t.id} DESC`).where(sql`${t.voidedAt} IS NULL AND ${t.result} != 'attempt'`),
    index('spray_logs_gym_logged_idx').on(t.gymId, t.loggedAt),
  ],
);

/** A like on a spray problem (S5), one per player. */
export const sprayLikes = sqliteTable(
  'spray_likes',
  { userId: text('user_id').notNull(), problemId: text('problem_id').notNull(), createdAt: integer('created_at').notNull() },
  (t) => [primaryKey({ columns: [t.userId, t.problemId] }), index('spray_likes_problem_idx').on(t.problemId)],
);

/**
 * A spray wall list (S7), on one wall. `kind` (personal, official, circuit, benchmarks) is checked in the app. `ownerId` is set for
 * personal lists only; gym kinds carry `createdByStaff` (a setter_staff id), never a player id. A deleted list keeps its row with the text wiped.
 */
export const sprayLists = sqliteTable(
  'spray_lists',
  {
    id: text('id').primaryKey(),
    gymId: text('gym_id').notNull(),
    wallId: text('wall_id').notNull(),
    kind: text('kind').notNull(),
    ownerId: text('owner_id'),
    createdByStaff: text('created_by_staff'),
    name: text('name').notNull(),
    description: text('description'),
    color: text('color'),
    isPublic: integer('is_public').notNull().default(0),
    position: integer('position').notNull().default(0),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
    deletedAt: integer('deleted_at'),
  },
  (t) => [
    check('spray_lists_public_check', sql`${t.isPublic} IN (0, 1)`),
    index('spray_lists_wall_idx').on(t.wallId, t.kind, t.position).where(sql`${t.deletedAt} IS NULL`),
    index('spray_lists_owner_idx').on(t.ownerId, t.wallId, t.createdAt),
    uniqueIndex('spray_lists_bench_uq').on(t.wallId).where(sql`${t.kind} = 'benchmarks' AND ${t.deletedAt} IS NULL`),
  ],
);

/** A list's problems in order (S7). Rows of deleted or hidden problems stay until removed; reads filter them per viewer. */
export const sprayListItems = sqliteTable(
  'spray_list_items',
  { listId: text('list_id').notNull(), problemId: text('problem_id').notNull(), position: integer('position').notNull(), addedAt: integer('added_at').notNull() },
  (t) => [
    primaryKey({ columns: [t.listId, t.problemId] }),
    index('spray_list_items_order_idx').on(t.listId, t.position, t.problemId),
    index('spray_list_items_problem_idx').on(t.problemId),
  ],
);

/** A save on a spray problem (S7), one per player. Private: no count is ever shown. Not `spray_problem_saves`, S3's write ledger. */
export const sprayBookmarks = sqliteTable(
  'spray_bookmarks',
  { userId: text('user_id').notNull(), problemId: text('problem_id').notNull(), createdAt: integer('created_at').notNull() },
  (t) => [primaryKey({ columns: [t.userId, t.problemId] }), index('spray_bookmarks_user_idx').on(t.userId, t.createdAt), index('spray_bookmarks_problem_idx').on(t.problemId)],
);

/** A crowd-grade vote (S5), a V grade 0 to 17, one per player. It counts only while the player has a live send. */
export const sprayVotes = sqliteTable(
  'spray_votes',
  {
    userId: text('user_id').notNull(),
    problemId: text('problem_id').notNull(),
    grade: integer('grade').notNull(),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.problemId] }), index('spray_votes_problem_idx').on(t.problemId, t.grade)],
);

/** A comment on a spray problem (S5). The id is made on the phone; a deleted one keeps its row with the body wiped. */
export const sprayComments = sqliteTable(
  'spray_comments',
  {
    id: text('id').primaryKey(),
    problemId: text('problem_id').notNull(),
    authorId: text('author_id').notNull(),
    body: text('body').notNull(),
    createdAt: integer('created_at').notNull(),
    editedAt: integer('edited_at'),
    deletedAt: integer('deleted_at'),
  },
  (t) => [index('spray_comments_problem_idx').on(t.problemId, t.createdAt), index('spray_comments_author_idx').on(t.authorId, t.createdAt)],
);

/** The setter's grade over time for a published problem (S5). */
export const sprayGradeHistory = sqliteTable(
  'spray_grade_history',
  { problemId: text('problem_id').notNull(), grade: integer('grade'), at: integer('at').notNull() },
  (t) => [primaryKey({ columns: [t.problemId, t.at] })],
);

/** One counted S5 write (S5): the hourly limits, and the token a write's later statements are guarded on. */
export const sprayActs = sqliteTable(
  'spray_acts',
  { id: text('id').primaryKey(), userId: text('user_id').notNull(), kind: text('kind').notNull(), createdAt: integer('created_at').notNull() },
  (t) => [index('spray_acts_user_idx').on(t.userId, t.kind, t.createdAt)],
);

/** A staff foot-rule preset for a gym (S4), shared by its spray walls and soft-removed. A problem stores the label as its own custom text. */
export const sprayFootPresets = sqliteTable(
  'spray_foot_presets',
  {
    id: text('id').primaryKey(),
    gymId: text('gym_id').notNull(),
    label: text('label').notNull(),
    createdByStaff: text('created_by_staff'),
    createdAt: integer('created_at').notNull(),
    removedAt: integer('removed_at'),
  },
  (t) => [
    uniqueIndex('spray_foot_presets_label_uq').on(t.gymId, sql`lower(${t.label})`).where(sql`${t.removedAt} IS NULL`),
    index('spray_foot_presets_gym_idx').on(t.gymId, t.createdAt),
  ],
);

/** One hold a spray problem uses, with its one role (S3). `holdId` is a `spray_holds.id`, never hard-deleted. */
export const sprayProblemHolds = sqliteTable(
  'spray_problem_holds',
  {
    problemId: text('problem_id').notNull(),
    holdId: text('hold_id').notNull(),
    role: text('role').notNull(),
    /** The setter's order, 1 to 60, when they numbered this hold (0079). */
    seq: integer('seq'),
  },
  (t) => [primaryKey({ columns: [t.problemId, t.holdId] }), index('spray_problem_holds_hold_idx').on(t.holdId)],
);

/** One create, edit, delete or hide of a spray problem (S3): the rate limits and the token a write's statements are guarded on. */
export const sprayProblemSaves = sqliteTable(
  'spray_problem_saves',
  {
    id: text('id').primaryKey(),
    problemId: text('problem_id').notNull(),
    userId: text('user_id').notNull(),
    kind: text('kind').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [index('spray_problem_saves_user_idx').on(t.userId, t.kind, t.createdAt), index('spray_problem_saves_user_time_idx').on(t.userId, t.createdAt)],
);

/** A climber follows a gym (K21): its new sets push like the home gym's. At most 20 per player. */
export const gymFollows = sqliteTable(
  'gym_follows',
  {
    userId: text('user_id').notNull(),
    gymSlug: text('gym_slug').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.gymSlug] })],
);

/** A comment on a climb (K8). `parentId` is reserved for replies; a deleted comment keeps its row with `body` wiped. */
export const climbComments = sqliteTable(
  'climb_comments',
  {
    id: text('id').primaryKey(),
    climbId: text('climb_id').notNull(),
    authorId: text('author_id').notNull(),
    parentId: text('parent_id'),
    body: text('body').notNull(),
    createdAt: integer('created_at').notNull(),
    deletedAt: integer('deleted_at'),
  },
  (t) => [
    index('climb_comments_climb_idx').on(t.climbId, t.createdAt),
    index('climb_comments_author_idx').on(t.authorId, t.createdAt),
    index('climb_comments_parent_idx').on(t.parentId),
  ],
);

/** A climber's named list of climbs (K11). A deleted list keeps its row with `name` wiped, so the hourly create count holds. */
export const lists = sqliteTable(
  'lists',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id').notNull(),
    name: text('name').notNull(),
    isPublic: integer('is_public').notNull().default(0),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
    deletedAt: integer('deleted_at'),
  },
  (t) => [index('lists_owner_idx').on(t.ownerId, t.createdAt)],
);

export const listItems = sqliteTable(
  'list_items',
  {
    listId: text('list_id').notNull(),
    climbId: text('climb_id').notNull(),
    addedAt: integer('added_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.listId, t.climbId] })],
);

// ---------- safety ----------

export const blocks = sqliteTable(
  'blocks',
  {
    blockerId: text('blocker_id').notNull(),
    blockedId: text('blocked_id').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.blockerId, t.blockedId] }),
    index('blocks_blocked_idx').on(t.blockedId),
  ],
);

export const reports = sqliteTable(
  'reports',
  {
    id: text('id').primaryKey(),
    reporterId: text('reporter_id').notNull(),
    targetType: text('target_type', { enum: ['player', 'crew', 'fa'] }).notNull(),
    targetId: text('target_id').notNull(),
    reason: text('reason').notNull(),
    note: text('note'),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [
    uniqueIndex('reports_uq').on(t.reporterId, t.targetType, t.targetId),
    index('reports_target_idx').on(t.targetType, t.targetId),
  ],
);

export const moderationHolds = sqliteTable(
  'moderation_holds',
  {
    targetType: text('target_type').notNull(),
    targetId: text('target_id').notNull(),
    heldAt: integer('held_at').notNull(),
    resolvedAt: integer('resolved_at'),
    resolution: text('resolution', { enum: ['keep', 'remove', 'suspend7', 'suspend_forever'] }),
    reviewedAt: integer('reviewed_at'), // the owner's last review; only reporters first seen after it count again (0017)
  },
  (t) => [primaryKey({ columns: [t.targetType, t.targetId] })],
);

// ---------- push (0019) ----------

/** One row per browser a player turned push on in. */
export const pushSubscriptions = sqliteTable(
  'push_subscriptions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    endpoint: text('endpoint').notNull().unique(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [index('push_subscriptions_user_idx').on(t.userId)],
);

/** Items already pushed to a player, so none is sent twice. */
export const pushSent = sqliteTable(
  'push_sent',
  {
    userId: text('user_id').notNull(),
    itemId: text('item_id').notNull(),
    at: integer('at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.itemId] })],
);

/** When a player was last pushed for a key, to space pushes out. */
export const pushThrottle = sqliteTable(
  'push_throttle',
  {
    userId: text('user_id').notNull(),
    key: text('key').notNull(),
    at: integer('at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.key] })],
);

// ---------- native push (0032) ----------

/** One row per iOS device the app registered with APNs; it belongs to whoever registered it last. */
export const nativePushTokens = sqliteTable(
  'native_push_tokens',
  {
    token: text('token').primaryKey(),
    playerId: text('player_id')
      .notNull()
      .references(() => players.id, { onDelete: 'cascade' }),
    platform: text('platform').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [index('native_push_tokens_player_idx').on(t.playerId), check('native_push_tokens_platform', sql`platform IN ('ios')`)],
);

// ---------- beta videos (0033) ----------

/** One short clip per climber per climb; the file is in R2 at beta/<id> (poster at beta/<id>.jpg). */
export const betaClips = sqliteTable(
  'beta_clips',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    climbId: text('climb_id').notNull(),
    gymId: text('gym_id').notNull(),
    kind: text('kind').notNull(),
    durationMs: integer('duration_ms').notNull(),
    bytes: integer('bytes').notNull(),
    contentType: text('content_type').notNull(),
    hasPoster: integer('has_poster').notNull().default(0),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [
    uniqueIndex('beta_clips_user_climb_idx').on(t.userId, t.climbId),
    index('beta_clips_climb_idx').on(t.climbId, t.createdAt),
  ],
);

// ---------- new-set push (0069) ----------

/** K15: the tick that first saw a live set complete and dated on its publish day. Never updated; pins its push hour. No player ids. */
export const newSetReady = sqliteTable('new_set_ready', {
  setId: text('set_id').primaryKey(),
  readyAt: integer('ready_at').notNull(),
});
