// The setting day as pieces of work (docs/plan/setting-day.md). A job is a stretch of climbs that came down and the
// boulders going up in its place ('strip'), or a few boulders added with nothing coming down ('fill'). `editJob` is the one
// place that says who may change what: the worker runs it on the saved job, the screen runs it on what it shows.
import { z } from 'zod';

/** Boulders in one setter's section. */
export const PER_SECTION = 4;
export const MAX_JOB_SPOTS = 80;
export const MAX_JOB_DOWN = 300;

const Id = z.string().min(1).max(80);
/**
 * Where a boulder goes: its place among the wall's climbs, on their own `spatialIndex` scale (4.5 is between the climbs
 * numbered 4 and 5; nobody else is renumbered), and the point on the floor plan.
 */
export const JobPlaceSchema = z.object({ wallId: Id, order: z.number().min(-1000).max(100_000), pin: z.tuple([z.number().finite(), z.number().finite()]) });
export type JobPlace = z.infer<typeof JobPlaceSchema>;
export const JobGradeSchema = z.number().int().min(0).max(17).nullable();
const ColorId = Id.nullable();

export const JobSpotSchema = JobPlaceSchema.extend({ id: Id, grade: JobGradeSchema, colorId: ColorId });
export type JobSpot = z.infer<typeof JobSpotSchema>;

export const JobDocSchema = z.object({
  kind: z.enum(['strip', 'fill']),
  /** The climber-map climbs that came down for it. */
  down: z.array(Id),
  setters: z.number().int().min(1).max(20),
  spots: z.array(JobSpotSchema),
  /** Who holds each section of four (a strip) or each boulder (a fill): a setter_staff id, or null. */
  who: z.array(Id.nullable()),
});
export type JobDoc = z.infer<typeof JobDocSchema>;

/** A climb that is down for a job, for drawing it faded and for keeping everyone's place along the wall. */
export const DownClimbSchema = z.object({ id: z.string(), wallId: z.string(), grade: z.string(), hex: z.string(), pin: z.tuple([z.number(), z.number()]), index: z.number() });
export type DownClimb = z.infer<typeof DownClimbSchema>;
export const JobSchema = JobDocSchema.extend({
  id: z.string(),
  state: z.enum(['open', 'up']),
  version: z.number().int(),
  at: z.number(),
  upAt: z.number().nullable(),
  busy: z.boolean(),
  climbs: z.array(DownClimbSchema),
  /** Once up: each boulder's climb on the climber map, by boulder id. */
  live: z.record(z.string(), z.string()),
});
export type SetterJob = z.infer<typeof JobSchema>;
export const JobsReadSchema = z.object({ rev: z.string(), me: z.string(), admin: z.boolean(), timezone: z.string(), names: z.record(z.string(), z.string()), jobs: z.array(JobSchema) });
export type JobsRead = z.infer<typeof JobsReadSchema>;

/** POST /gyms/:slug/jobs. `id` is made by the phone, so a press sent twice is one job. */
export const NewJobSchema = z
  .object({
    id: z.uuid(),
    kind: z.enum(['strip', 'fill']),
    down: z.array(Id).max(MAX_JOB_DOWN),
    setters: z.number().int().min(1).max(20),
    spots: z.array(JobSpotSchema.extend({ id: z.uuid() })).min(1).max(MAX_JOB_SPOTS),
  })
  .refine((j) => (j.kind === 'strip') === j.down.length > 0, 'down');
export type NewJob = z.infer<typeof NewJobSchema>;

export const JobEditSchema = z.discriminatedUnion('op', [
  /** `spots`: what was in the section before it was given up, put back with it (undo). */
  z.object({ op: z.literal('claim'), section: z.number().int().min(0), spots: z.array(JobSpotSchema.pick({ id: true, grade: true, colorId: true })).max(PER_SECTION).optional() }),
  z.object({ op: z.literal('release'), section: z.number().int().min(0), clear: z.boolean() }),
  z.object({ op: z.literal('set'), id: Id, grade: JobGradeSchema.optional(), colorId: ColorId.optional() }),
  /** `first`: what `a` held when they were swapped. A press sent twice finds something else there and changes nothing. */
  z.object({ op: z.literal('swap'), a: Id, b: Id, first: JobSpotSchema.pick({ grade: true, colorId: true }) }),
  /** Only before anyone has started: the new count and where each boulder goes. */
  z.object({ op: z.literal('resize'), setters: z.number().int().min(1).max(20), spots: z.array(JobSpotSchema.extend({ id: z.uuid() })).min(1).max(MAX_JOB_SPOTS) }),
  z.object({ op: z.literal('add'), spot: JobSpotSchema.extend({ id: z.uuid() }), at: z.number().int().min(0).optional() }),
  z.object({ op: z.literal('remove'), id: Id }),
]);
export type JobEdit = z.infer<typeof JobEditSchema>;

export type JobRefusal = 'taken' | 'not_yours' | 'started' | 'gone' | 'full';
export type JobEdited = { doc: JobDoc } | { error: JobRefusal; holder?: string };

export const sectionsIn = (n: number): number => Math.ceil(n / PER_SECTION);
/** The index into `who` that holds boulder `i`. */
export const holdIndex = (doc: Pick<JobDoc, 'kind'>, i: number): number => (doc.kind === 'fill' ? i : Math.floor(i / PER_SECTION));
export const holderOf = (doc: Pick<JobDoc, 'kind' | 'who'>, i: number): string | null => doc.who[holdIndex(doc, i)] ?? null;
/** A boulder that can go up. */
export const isSpotSet = (s: Pick<JobSpot, 'grade' | 'colorId'>): boolean => s.grade !== null && s.colorId !== null;
export const spotsSet = (doc: Pick<JobDoc, 'spots'>): JobSpot[] => doc.spots.filter(isSpotSet);
const touched = (s: JobSpot) => s.grade !== null || s.colorId !== null;
const inSection = (section: number) => (_: unknown, i: number) => Math.floor(i / PER_SECTION) === section;

/** The job as it stands after `e` by `me`, or why not. An edit that already holds (a press sent twice) changes nothing. */
export function editJob(doc: JobDoc, e: JobEdit, me: string, admin = false): JobEdited {
  const at = (id: string) => doc.spots.findIndex((s) => s.id === id);
  const refuse = (i: number): JobEdited => {
    const holder = holderOf(doc, i);
    return holder ? { error: 'taken', holder } : { error: 'not_yours' };
  };
  const mine = (i: number) => holderOf(doc, i) === me;
  switch (e.op) {
    case 'claim': {
      if (doc.kind !== 'strip' || e.section >= doc.who.length) return { error: 'gone' };
      const holder = doc.who[e.section];
      if (holder && holder !== me) return { error: 'taken', holder };
      const back = new Map((e.spots ?? []).map((s) => [s.id, s]));
      const spots = doc.spots.map((s, i) => {
        const was = inSection(e.section)(s, i) && !touched(s) ? back.get(s.id) : undefined;
        return was ? { ...s, grade: was.grade, colorId: was.colorId } : s;
      });
      return { doc: { ...doc, spots, who: doc.who.map((w, i) => (i === e.section ? me : w)) } };
    }
    case 'release': {
      if (doc.kind !== 'strip' || e.section >= doc.who.length) return { error: 'gone' };
      const holder = doc.who[e.section];
      if (!holder) return { doc };
      if (holder !== me && !admin) return { error: 'taken', holder };
      const spots = e.clear ? doc.spots.map((s, i) => (inSection(e.section)(s, i) ? { ...s, grade: null, colorId: null } : s)) : doc.spots;
      return { doc: { ...doc, spots, who: doc.who.map((w, i) => (i === e.section ? null : w)) } };
    }
    case 'set': {
      const i = at(e.id);
      if (i < 0) return { error: 'gone' };
      if (!mine(i)) return refuse(i);
      const s = doc.spots[i]!;
      const now = { ...s, grade: e.grade === undefined ? s.grade : e.grade, colorId: e.colorId === undefined ? s.colorId : e.colorId };
      return { doc: { ...doc, spots: doc.spots.map((x, k) => (k === i ? now : x)) } };
    }
    case 'swap': {
      const [a, b] = [at(e.a), at(e.b)];
      if (a < 0 || b < 0) return { error: 'gone' };
      if (!mine(a)) return refuse(a);
      if (!mine(b)) return refuse(b);
      const [x, y] = [doc.spots[a]!, doc.spots[b]!];
      if (x.grade !== e.first.grade || x.colorId !== e.first.colorId) return { doc };
      const put = (s: JobSpot, from: JobSpot) => ({ ...s, grade: from.grade, colorId: from.colorId });
      return { doc: { ...doc, spots: doc.spots.map((s, k) => (k === a ? put(x, y) : k === b ? put(y, x) : s)) } };
    }
    case 'resize': {
      if (doc.kind !== 'strip') return { error: 'gone' };
      if (doc.who.some(Boolean) || doc.spots.some(touched)) return { error: 'started' };
      return { doc: { ...doc, setters: e.setters, spots: e.spots.map((s) => ({ ...s, grade: null, colorId: null })), who: Array.from({ length: sectionsIn(e.spots.length) }, () => null) } };
    }
    case 'add': {
      if (doc.kind !== 'fill') return { error: 'gone' };
      if (at(e.spot.id) >= 0) return { doc };
      if (doc.spots.length >= MAX_JOB_SPOTS) return { error: 'full' };
      const i = Math.min(e.at ?? doc.spots.length, doc.spots.length);
      const ins = <T,>(l: T[], v: T) => [...l.slice(0, i), v, ...l.slice(i)];
      return { doc: { ...doc, spots: ins(doc.spots, e.spot), who: ins(doc.who, me) } };
    }
    case 'remove': {
      if (doc.kind !== 'fill') return { error: 'gone' };
      const i = at(e.id);
      if (i < 0) return { doc };
      if (!mine(i) && !admin) return refuse(i);
      if (doc.spots.length === 1) return { error: 'gone' };
      return { doc: { ...doc, spots: doc.spots.filter((_, k) => k !== i), who: doc.who.filter((_, k) => k !== i) } };
    }
  }
}
