// The setter app's API shapes (spec 2026-12-06-setter-round1-design.md). Statuses keep Plastic's numbers.
import { z } from 'zod';
import { PartSchema } from './api';
import { DNA_SKILLS } from './dna';
import { GradeTargetsSchema } from './setterTargets';
import { ropeGradeLabel, type WallKind } from './setterRopes';

const Pt = z.tuple([z.number(), z.number()]);

export const SETTER_STATUS = { NOT_SET: 1, COMPLETE: 5, CHECKED_OFF: 6, CUT_SHORT: 7 } as const;
/** Every stored status, for reading history. Plastic's names for 2–4 aren't known; they show as numbers. Pickers offer OFFERED_STATUSES only. */
export const STATUS_NAMES: Record<number, string> = {
  1: 'Not set',
  2: 'Status 2',
  3: 'Status 3',
  4: 'Status 4',
  5: 'Complete',
  6: 'Checked off',
  7: 'Cut short',
};
/** What the app offers since round 4 (owner: "not set, complete, and then a button to publish"). */
export const OFFERED_STATUSES: readonly number[] = [SETTER_STATUS.NOT_SET, SETTER_STATUS.COMPLETE];

/** The tags a setter can put on a climb: VEKT's 18 skills, which climbers' DNA also reads. */
export const SETTER_TAGS = [...DNA_SKILLS.terrain, ...DNA_SKILLS.holds, ...DNA_SKILLS.movement] as string[];
const Tag = z.string().refine((t) => SETTER_TAGS.includes(t), 'unknown tag');
/** What a climb stores: a skill id or a gym tag key (`tag-…`). The worker checks it against the gym's live tags. */
const TagKey = z.string().min(1).max(60);

/** The highest stored grade on either scale: V17 on a boulder wall, 5.14d on a rope wall (setterRopes.ts). */
export const MAX_GRADE = 26;
const Grade = z.number().int().min(0).max(MAX_GRADE).nullable();
const Hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const SetterRoleSchema = z.enum(['admin', 'setter']);
export type SetterRole = z.infer<typeof SetterRoleSchema>;

export const SetterMeSchema = z.object({
  email: z.string(),
  gyms: z.array(z.object({ slug: z.string(), name: z.string(), role: SetterRoleSchema })),
});
export type SetterMe = z.infer<typeof SetterMeSchema>;

export const SetterStaffSchema = z.object({ id: z.string(), email: z.string(), name: z.string(), role: SetterRoleSchema, joined: z.boolean() });
export type SetterStaff = z.infer<typeof SetterStaffSchema>;
export const AddStaffSchema = z.object({ email: z.string().trim().toLowerCase().email(), name: z.string().trim().min(1).max(40), role: SetterRoleSchema });

const ColorFamilySchema = z.enum(['warm', 'cool', 'neutral']);
export const SetterColorSchema = z.object({
  id: z.string(),
  name: z.string(),
  hex: z.string(),
  hex2: z.string().nullable(),
  gradeStart: z.number().nullable(),
  gradeEnd: z.number().nullable(),
  sort: z.number(),
  family: ColorFamilySchema,
});
export type SetterColor = z.infer<typeof SetterColorSchema>;
export const ColorBodySchema = z.object({
  name: z.string().trim().min(1).max(30),
  hex: Hex,
  hex2: Hex.nullable().default(null),
  gradeStart: Grade.default(null),
  gradeEnd: Grade.default(null),
  sort: z.number().int().default(0),
  /** Left out: a new colour takes it from the name, an edit keeps the stored one. */
  family: ColorFamilySchema.optional(),
});

export const ClashSchema = z.object({ a: z.string(), b: z.string(), reason: z.string().max(60).default('red-green') });
export type Clash = z.infer<typeof ClashSchema>;
export const ClashBodySchema = z.object({ a: z.string(), b: z.string() });

export const SetterClimbSchema = z.object({
  id: z.string(),
  setId: z.string(),
  wallId: z.string(),
  colorId: z.string().nullable(),
  grade: z.number().nullable(),
  status: z.number(),
  setterIds: z.array(z.string()),
  tags: z.array(z.string()),
  risk: z.number(),
  intensity: z.number(),
  complexity: z.number(),
  notes: z.string().nullable(),
  name: z.string().nullable(),
  gem: z.boolean(),
  benchmark: z.boolean(),
  points: z.number().nullable(),
  pin: Pt.nullable(),
  dateSet: z.number().nullable(),
  live: z.boolean(),
  stripped: z.boolean(),
  version: z.number(),
  claimedBy: z.string().nullable(), // the holder's staff id; null in the pool
  stretch: z.number().nullable(),
  pos: z.number().nullable(),
});
export type SetterClimb = z.infer<typeof SetterClimbSchema>;

export const ClimbEditSchema = z.object({
  version: z.number().int(),
  colorId: z.string().nullable(),
  grade: Grade,
  status: z.number().int().min(1).max(7),
  setterIds: z.array(z.string()).max(10),
  tags: z.array(TagKey).max(30),
  risk: z.number().int().min(0).max(3),
  intensity: z.number().int().min(0).max(3),
  complexity: z.number().int().min(0).max(3),
  notes: z.string().max(500).nullable(),
  name: z.string().max(60).nullable(),
  gem: z.boolean(),
  benchmark: z.boolean(),
  points: z.number().int().min(0).max(10000).nullable(),
  pin: Pt.nullable(),
  dateSet: z.number().int().nullable(),
  // Another wall moves the climb there (GET /climbs/:id/walls lists where it can go). Left out, or its own wall: no move.
  wallId: z.string().optional(),
});
export type ClimbEdit = z.infer<typeof ClimbEditSchema>;
/** GET /climbs/:id/walls: the walls a climb can move to. `logged`: climbers have logged it on its wall, so it stays there. */
export type MoveWall = { id: string; name: string };
export type MoveWalls = { walls: MoveWall[]; logged: boolean };

/** POST /climbs/tag: add and remove style tags on many climbs at once. */
export const BulkTagSchema = z.object({
  ids: z.array(z.string()).min(1).max(200),
  add: z.array(TagKey).max(30).default([]),
  remove: z.array(TagKey).max(30).default([]),
});
export type BulkTag = z.infer<typeof BulkTagSchema>;
/** `saved`: each changed climb as it now is (its new version and tags), so a page can update its copy without a re-read. */
export type BulkTagResult = { changed: string[]; skipped: { id: string; reason: 'not_yours' | 'not_found' | 'stale' }[]; saved: { id: string; version: number; tags: string[] }[] };

export const SetterSetSchema = z.object({
  id: z.string(),
  name: z.string(),
  setDate: z.number(),
  notes: z.string().nullable(),
  status: z.enum(['pending', 'current', 'past']),
  climbs: z.array(SetterClimbSchema),
});
export type SetterSet = z.infer<typeof SetterSetSchema>;

export const SetterGymSchema = z.object({
  slug: z.string(),
  name: z.string(),
  role: SetterRoleSchema,
  runByVekt: z.boolean(),
  staleWeeks: z.number(),
  walls: z.array(
    z.object({ id: z.string(), name: z.string(), setDate: z.number().nullable(), climbs: z.number(), pending: z.boolean(), stale: z.boolean() }),
  ),
  colors: z.array(SetterColorSchema),
  staff: z.array(SetterStaffSchema),
});
export type SetterGym = z.infer<typeof SetterGymSchema>;

export const SetterWallSchema = z.object({
  id: z.string(),
  name: z.string(),
  gymSlug: z.string(),
  polyline: z.array(Pt),
  zone: z.array(Pt).nullable(),
  labelAt: Pt,
  pads: z.array(z.array(Pt)),
  parts: z.array(PartSchema).nullable().optional(),
  current: SetterSetSchema.nullable(),
  pending: SetterSetSchema.nullable(),
  past: z.array(z.object({ id: z.string(), name: z.string(), setDate: z.number() })),
  ageDays: z.number().nullable(), // whole days since the current set went up, in the gym's zone; null when nothing is up
  rotationWeeks: z.number(), // the wall's own rotation, else the gym's; 0 means none
  limitWeeks: z.number().optional(), // a rope wall's limit (round 3, ropes); absent = rotationWeeks
  rev: z.string(), // a stamp of the current and pending sets (and which set is shown); GET /walls/:id?rev=<this> answers 204 while it holds
});
export type SetterWall = z.infer<typeof SetterWallSchema>;

/** Climbs per grade for one colour; keys "0".."26" (V0..V17 on boulders, 5.Intro..5.14d on ropes), or "none" for no grade. */
export const DistributionSchema = z
  .array(z.object({ colorId: z.string(), counts: z.record(z.string().regex(/^(none|[0-9]|1[0-9]|2[0-6])$/), z.number().int().min(0).max(40)) }))
  .max(20);
export type Distribution = z.infer<typeof DistributionSchema>;

const FIVE_YEARS_MS = 5 * 365 * 86_400_000;

export const NewSetSchema = z.object({
  name: z.string().trim().min(1).max(60),
  // a date no calendar has, or years off, breaks every screen that shows the wall
  setDate: z.number().int().refine((ms) => Math.abs(ms - Date.now()) <= FIVE_YEARS_MS),
  notes: z.string().max(500).nullable().default(null),
  distribution: DistributionSchema,
  setNow: z.boolean(),
});

export const NewClimbSchema = z.object({ setId: z.string(), colorId: z.string().nullable(), grade: Grade });

/**
 * POST /sets/:id/publish: with `allFinished`, a set with any climb below status 5 is refused (409 not_ready) and nothing
 * is written. A set goes up whole (D11): `finishedOnly` stays in the schema only so an older app that sends it is answered
 * 400 whole_sets_only, with nothing changed.
 */
export const PublishSchema = z.object({ finishedOnly: z.boolean().optional(), allFinished: z.boolean().optional() });

export const StripSchema = z.union([
  z.object({ ids: z.array(z.string()).min(1).max(100) }),
  z.object({ setId: z.string(), colorIds: z.array(z.string()).min(1) }),
  z.object({ setId: z.string(), tags: z.array(TagKey).min(1) }),
]);

export const AssignmentSchema = z.object({
  date: z.string(),
  sets: z.array(z.object({ wall: z.object({ id: z.string(), name: z.string() }), set: SetterSetSchema })),
});
export type Assignment = z.infer<typeof AssignmentSchema>;

export const WallSettingsSchema = z.object({
  rotationWeeks: z.number().int().min(0).max(520).nullable(),
  stretchSize: z.number().int().min(1).max(12),
  gradeTargets: GradeTargetsSchema.nullable().optional(), // absent leaves the wall's targets as they are; null clears them
});
export type WallSettings = z.infer<typeof WallSettingsSchema>;

/** PUT /gyms/:slug/settings: the rotation a wall without its own one uses. */
export const GymSettingsSchema = z.object({ staleWeeks: z.number().int().min(1).max(520) });
export type GymSettings = z.infer<typeof GymSettingsSchema>;

export const SetterDueSchema = z.object({
  today: z.string(), // YYYY-MM-DD in the gym's zone
  over: z.number(), // walls past their rotation
  unread: z.number().int().optional(), // the caller's unread setter notices (track B's bell)
  day: z
    .object({
      date: z.string(),
      walls: z.array(z.object({ id: z.string(), name: z.string(), slots: z.number(), done: z.number(), setters: z.array(z.string()) })),
    })
    .nullable(), // pending or current sets whose set_date is today; null when none
  walls: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      setDate: z.number().nullable(), // current set's date, ms
      ageDays: z.number().nullable(),
      rotationWeeks: z.number(), // resolved: wall's, else gym's
      limitWeeks: z.number().optional(), // a rope wall's limit (round 3, ropes); absent = rotationWeeks
      ownRotation: z.number().nullable(), // setter_walls.rotation_weeks as stored
      stretchSize: z.number(),
      daysLeft: z.number().nullable(), // negative = over; null when nothing is up or rotation is 0
      climbs: z.number(),
      pendingDate: z.number().nullable(),
    }),
  ),
});
export type SetterDue = z.infer<typeof SetterDueSchema>;

/** A grade as setters and climbers read it: V0–V17 on a boulder wall, 5.Intro–5.14d on a rope wall (setterRopes.ts). */
export const gradeLabelOf = (grade: number | null, kind: WallKind): string =>
  kind === 'rope' ? ropeGradeLabel(grade) : grade == null ? 'V?' : `V${grade}`;

export const WarningSchema = z.object({
  kind: z.enum(['duplicate', 'same-colour-neighbour', 'family-neighbour', 'clash-neighbour', 'hand-repeat', 'hand-bunched', 'bad-remainder', 'grade-neighbour', 'duplicate-far', 'style-cluster']),
  slotIds: z.array(z.string()),
  staffIds: z.array(z.string()),
  text: z.string(),
});

export const DayPlanSchema = z.object({
  walls: z.array(z.object({ wallId: z.string(), distribution: DistributionSchema })).max(40),
  rev: z.string(), // the day's rev the plan was made from; a different current rev answers 409 stale (a save without one is refused)
});
export type DayPlan = z.infer<typeof DayPlanSchema>;

/** One setting day: every wall of the gym with its set on this date (if any), the colours, clashes and the day's warnings. */
export const SetterDaySchema = z.object({
  date: z.string(), // YYYY-MM-DD in the gym's zone
  rev: z.string(), // changes whenever a claim, take, release, move, style change or delete touches the day
  me: z.string(), // the caller's staff id
  unread: z.number().int().optional(), // the caller's unread setter notices (track B's bell)
  targets: GradeTargetsSchema.nullable(), // the gym's target grade spread; null when none is set
  maxGrade: z.number(), // the count grid's last grade: max of 10, active colours' gradeEnd, live and planned climbs' grades on boulder walls; at most 17 (V17)
  walls: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      structure: z.string(),
      wallOrder: z.number(),
      stretchSize: z.number(),
      targets: GradeTargetsSchema.nullable(), // this wall's own target spread; null when it follows the gym's
      stretches: z.array(z.object({ n: z.number(), staffId: z.string().nullable() })), // ceil(slots / stretchSize) of them; staffId null when open
      set: z.object({ id: z.string(), status: z.enum(['pending', 'current']), climbs: z.array(SetterClimbSchema) }).nullable(), // this date's set
      otherPending: z.object({ setDate: z.number(), climbs: z.array(SetterClimbSchema) }).nullable(), // a pending set on another date: saving moves it to this day
      live: z.array(z.object({ id: z.string(), colorId: z.string().nullable(), grade: z.number().nullable() })), // current climbs, not stripped
      ageDays: z.number().nullable(), // whole days since the wall's current set went up, in the gym's zone; null when nothing is up
      rotationWeeks: z.number(), // the wall's own rotation, else the gym's; 0 means none
      limitWeeks: z.number().optional(), // a rope wall's limit (round 3, ropes); absent = rotationWeeks
    }),
  ), // every wall of the gym, wall order
  colors: z.array(SetterColorSchema),
  clashes: z.array(z.tuple([z.string(), z.string()])),
  staff: z.array(SetterStaffSchema),
  names: z.record(z.string(), z.string()), // staff id to name: everyone in `staff` plus removed staff who still hold something
  warnings: z.array(WarningSchema),
});
export type SetterDay = z.infer<typeof SetterDaySchema>;

/** POST /sets/:id/stretches/:n/claim: no body (or no staffId) claims it for the caller; an admin may name a setter to assign it to. */
export const ClaimStretchSchema = z.object({ staffId: z.string().min(1).optional() });
/** POST /sets/:id/stretches/:n/release. `unlessFinished`: refuse (409 `has_finished`, nothing written) when a boulder in the stretch is finished. No body releases as before. */
export const ReleaseStretchSchema = z.object({ unlessFinished: z.boolean().optional() });
export const TakeSchema = z.object({ stretch: z.number().int().min(0), pos: z.number().int().min(0), tag: Tag.nullable().default(null) });
export type Take = z.infer<typeof TakeSchema>;
export const MoveSchema = z.object({ pos: z.number().int().min(0) });
export const ClimbStyleSchema = z.object({ tag: Tag.nullable() });

// Stage 6: the crew's task list, days off and the calendar.
/** A real calendar day, YYYY-MM-DD. */
export const DayStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((d) => {
    const ms = Date.parse(`${d}T00:00:00Z`);
    return !Number.isNaN(ms) && new Date(ms).toISOString().startsWith(d);
  });
/** PUT /sets/:id: rename a set, change its notes, and (a pending set only) move it to another day. */
export const SetEditSchema = z.object({
  name: z.string().trim().min(1).max(60),
  notes: z.string().max(500).nullable(),
  setDate: DayStringSchema.optional(),
});
export type SetEdit = z.infer<typeof SetEditSchema>;
export const TaskKindSchema = z.enum(['strip', 'wash', 'inspect', 'other']);
export type TaskKind = z.infer<typeof TaskKindSchema>;
export const SetterTaskSchema = z.object({
  id: z.string(),
  kind: TaskKindSchema,
  title: z.string(),
  wallId: z.string().nullable(),
  wallName: z.string().nullable(),
  dueDay: z.string().nullable(),
  assignee: z.string().nullable(), // staff id
  doneAt: z.number().nullable(),
  doneBy: z.string().nullable(), // staff id
  createdBy: z.string(), // staff id
});
export type SetterTask = z.infer<typeof SetterTaskSchema>;
export const TaskBodySchema = z.object({
  kind: TaskKindSchema,
  title: z.string().trim().min(1).max(80),
  wallId: z.string().min(1).nullable().optional(),
  dueDay: DayStringSchema.nullable().optional(),
  assignee: z.string().min(1).nullable().optional(),
});
export type TaskBody = z.infer<typeof TaskBodySchema>;
export const SetterTasksSchema = z.object({ tasks: z.array(SetterTaskSchema), names: z.record(z.string(), z.string()) });
export type SetterTasks = z.infer<typeof SetterTasksSchema>;
export const DayOffSchema = z.object({ staffId: z.string(), day: DayStringSchema });
export const DayOffBodySchema = DayOffSchema.extend({ off: z.boolean() });
export const SetterCalendarSchema = z.object({
  days: z.array(
    z.object({
      day: z.string(),
      sets: z.array(z.object({ wallId: z.string(), wallName: z.string(), status: z.enum(['pending', 'current']), slots: z.number(), taken: z.number() })),
      off: z.array(z.string()), // staff ids
      tasks: z.number(), // open tasks due that day
      due: z.array(z.string()), // shown names of walls whose current set reaches its rotation that day (an overdue wall shows on today)
      dueWalls: z.array(z.object({ id: z.string(), name: z.string(), ageDays: z.number().nullable(), rotationWeeks: z.number(), limitWeeks: z.number().optional() })), // the same walls as `due`, in the same order, with their ids, age (today) and rotation
      conflicts: z.array(z.string()), // plain sentences: "Jared is off but holds 4 slots"
    }),
  ), // only days that have something
  names: z.record(z.string(), z.string()),
});
export type SetterCalendar = z.infer<typeof SetterCalendarSchema>;

// Stage 7: reports. Counts only; no climber ids or names.
const CountsByKey = z.record(z.string(), z.number());
export const SetterReportSettersSchema = z.object({
  from: DayStringSchema,
  to: DayStringSchema,
  total: z.number(), // climbs in the range, each counted once
  runByVekt: z.boolean(), // false: the gym's climbs still come from Plastic, so there is no setter data to count
  setters: z.array(
    z.object({
      staffId: z.string(),
      name: z.string(),
      climbs: z.number(),
      sets: z.number(),
      gems: z.number(),
      grades: CountsByKey, // "0".."17" or "none"
      styles: CountsByKey,
    }),
  ),
});
export type SetterReportSetters = z.infer<typeof SetterReportSettersSchema>;
export const SetterReportSpreadSchema = z.object({
  total: z.number(),
  grades: CountsByKey,
  colors: z.array(z.object({ colorId: z.string().nullable(), name: z.string(), hex: z.string(), count: z.number() })),
  styles: CountsByKey,
  targets: GradeTargetsSchema.nullable(),
  walls: z.array(z.object({ id: z.string(), name: z.string(), total: z.number(), grades: CountsByKey })),
});
export type SetterReportSpread = z.infer<typeof SetterReportSpreadSchema>;
export const SetterReportClimbsSchema = z.object({
  climbs: z.array(
    z.object({
      id: z.string(),
      wallName: z.string(),
      colorId: z.string().nullable(), // the gym's setter colour, when the climb is linked to one
      colorName: z.string().nullable(),
      hex: z.string().nullable(),
      hex2: z.string().nullable(), // the second colour of a two-colour hold
      grade: z.number().nullable(),
      consensus: z.number().nullable(),
      stiffness: z.number().nullable(), // consensus minus grade
      sends: z.number(),
      tries: z.number(),
      ageDays: z.number(),
      setters: z.array(z.string()),
    }),
  ),
});
export type SetterReportClimbs = z.infer<typeof SetterReportClimbsSchema>;
