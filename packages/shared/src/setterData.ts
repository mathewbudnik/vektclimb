// Setter round 3, track C: climber-facing and data. What climbers see (hidden grades, hidden setter names), printed
// climb tags, feedback on climbs, the engagement report, report additions and CSV exports. Counts only: nothing here
// carries a climber's name or id.
import { z } from 'zod';
import { SetterReportClimbsSchema, SetterReportSettersSchema } from './setter';

// What climbers see.

/** Hide grades on a new set: 0 = off, N = the first N days of a set, -1 = always. */
export const HIDE_GRADES_ALWAYS = -1;
const hideDays = z.number().int().min(-1).max(60);
/** Boulders (`hideGradesDays`) and ropes (`hideGradesDaysRope`) each have their own setting, as in Plastic. */
export const ClimberViewSchema = z.object({
  hideGradesDays: hideDays,
  hideGradesDaysRope: hideDays,
  hideSetters: z.boolean(),
});
export type ClimberView = z.infer<typeof ClimberViewSchema>;
export const DEFAULT_CLIMBER_VIEW: ClimberView = { hideGradesDays: 0, hideGradesDaysRope: 0, hideSetters: false };

/**
 * Whether climbers see a set's grades yet. `daysUp` is whole days in the gym's zone since the set went up (0 on the day
 * it went up). With 7 days hidden, a set is hidden on days 0 to 6 (its first seven days) and shown from day 7, the
 * eighth day.
 */
export const gradesHidden = (hideGradesDays: number, daysUp: number): boolean =>
  hideGradesDays === HIDE_GRADES_ALWAYS ? true : hideGradesDays > 0 && daysUp < hideGradesDays;

// Printed climb tags. The owner's definition is "not a hard definition yet", so what a tag shows lives here as data.

/** Always on a tag: the grade, the colour band with the colour's name, the QR and the wall line. */
export const TAG_FIELDS_ALWAYS = ['grade', 'color', 'qr', 'wall'] as const;
/** Off by default; a gym turns them on and the choice is saved for the gym. */
export const TAG_FIELDS_OPTIONAL = [
  { key: 'setters', label: 'Setter names' },
  { key: 'dateSet', label: 'Date set' },
  { key: 'style', label: 'Style' },
  { key: 'gem', label: 'Gem' },
] as const;
export type TagOptionalField = (typeof TAG_FIELDS_OPTIONAL)[number]['key'];
export const TAG_LAYOUTS = ['wide', 'narrow', 'small'] as const;
export type TagLayout = (typeof TAG_LAYOUTS)[number];
export const TAG_PAPERS = ['a4', 'letter'] as const;
export type TagPaper = (typeof TAG_PAPERS)[number];

export const TagSettingsSchema = z.object({
  fields: z.object({ setters: z.boolean(), dateSet: z.boolean(), style: z.boolean(), gem: z.boolean() }),
  layout: z.enum(TAG_LAYOUTS),
  paper: z.enum(TAG_PAPERS),
});
export type TagSettings = z.infer<typeof TagSettingsSchema>;
export const DEFAULT_TAG_SETTINGS: TagSettings = {
  fields: { setters: false, dateSet: false, style: false, gem: false },
  layout: 'wide',
  paper: 'a4',
};
/** A stored choice read back; anything unreadable is the default, and a gym that hides setter names never prints them. */
export function tagSettingsOf(json: string | null, hideSetters = false): TagSettings {
  let parsed: TagSettings = DEFAULT_TAG_SETTINGS;
  try {
    const r = TagSettingsSchema.safeParse(JSON.parse(json ?? 'null'));
    if (r.success) parsed = r.data;
  } catch {
    // keep the default
  }
  return hideSetters ? { ...parsed, fields: { ...parsed.fields, setters: false } } : parsed;
}

/** GET /gyms/:slug/climber-view: both settings and the saved tag choice, plus the public link a tag's QR opens. */
export const ClimberViewReadSchema = z.object({ view: ClimberViewSchema, tags: TagSettingsSchema });
export type ClimberViewRead = z.infer<typeof ClimberViewReadSchema>;

/** GET /gyms/:slug/real-grades (staff): every climb up now by id, whatever the climber map hides. Null: not graded yet. */
export const RealGradesSchema = z.record(z.string(), z.object({ label: z.string(), numeric: z.number() }).nullable());
export type RealGrades = z.infer<typeof RealGradesSchema>;

/** The live site, so a tag printed from any copy of the app opens the real map. */
export const PUBLIC_ORIGIN = 'https://vektclimb.com';
/**
 * Where a tag's QR goes. The climber app has no page for one climb; the map opens a wall's sheet from `?wall=` and picks
 * the gym from `?gym=`, so a tag opens its wall on its gym's map.
 */
export const tagLink = (gymSlug: string, wallId: string, origin = PUBLIC_ORIGIN): string =>
  `${origin}/?gym=${encodeURIComponent(gymSlug)}&wall=${encodeURIComponent(wallId)}`;

// Reports: additions to the Setters and Climbs reports, and the Climbs tab's filter and sort (shared so a CSV of the
// tab matches the rows on screen).

const SetterRowSchema = SetterReportSettersSchema.shape.setters.element;
export const SetterReportSettersPlusSchema = SetterReportSettersSchema.extend({
  setters: z.array(
    SetterRowSchema.extend({
      walls: z.number(), // distinct walls set on
      perSet: z.number(), // climbs per set, one decimal
      topColor: z.object({ name: z.string(), hex: z.string(), count: z.number() }).nullable(), // the colour they set most
    }),
  ),
});
export type SetterReportSettersPlus = z.infer<typeof SetterReportSettersPlusSchema>;

const ClimbRowSchema = SetterReportClimbsSchema.shape.climbs.element;
export const SetterReportClimbsPlusSchema = z.object({
  climbs: z.array(ClimbRowSchema.extend({ setterClimbId: z.string().nullable(), setterIds: z.array(z.string()), tags: z.array(z.string()).optional() })), // tags: the setter's style tags (the phone's style filter); absent from an older worker
});
export type SetterReportClimbsPlus = z.infer<typeof SetterReportClimbsPlusSchema>;
export type ReportClimbRow = SetterReportClimbsPlus['climbs'][number];

export type SortKey = 'sends' | 'tries' | 'stiffness' | 'age' | 'grade';
export type QuickFilter = 'untried' | 'harder' | 'easier';
export const SORT_KEYS: SortKey[] = ['sends', 'tries', 'stiffness', 'age', 'grade'];
export const QUICK_FILTERS: QuickFilter[] = ['untried', 'harder', 'easier'];

type Sortable = { sends: number; tries: number; stiffness: number | null; ageDays: number; grade: number | null };
const valueOf = (c: Sortable, key: SortKey): number | null => {
  switch (key) {
    case 'sends': return c.sends;
    case 'tries': return c.tries;
    case 'stiffness': return c.stiffness;
    case 'age': return c.ageDays;
    case 'grade': return c.grade;
  }
};

/** A sorted copy. Climbs with no value for the key (no grade, no consensus) come last either way; ties keep their order. */
export function sortClimbs<T extends Sortable>(rows: T[], key: SortKey, dir: 'asc' | 'desc'): T[] {
  const sign = dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = valueOf(a, key);
    const y = valueOf(b, key);
    if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1;
    return (x - y) * sign;
  });
}

export function filterClimbs<T extends Sortable>(rows: T[], filter: QuickFilter | null): T[] {
  if (!filter) return rows;
  if (filter === 'untried') return rows.filter((c) => c.sends === 0 && c.tries === 0);
  return rows.filter((c) => (filter === 'harder' ? (c.stiffness ?? 0) > 0 : (c.stiffness ?? 0) < 0));
}

/** The Climbs tab's roll-up: one line per wall or per setter, with climbs, sends, tries and untried climbs. */
export type RollUp = { key: string; climbs: number; sends: number; tries: number; untried: number };
export function rollUp(rows: Pick<ReportClimbRow, 'wallName' | 'setters' | 'sends' | 'tries'>[], by: 'wall' | 'setter'): RollUp[] {
  const out = new Map<string, RollUp>();
  for (const r of rows) {
    const keys = by === 'wall' ? [r.wallName] : r.setters.length ? r.setters : ['No setter'];
    for (const key of keys) {
      const e = out.get(key) ?? { key, climbs: 0, sends: 0, tries: 0, untried: 0 };
      e.climbs += 1;
      e.sends += r.sends;
      e.tries += r.tries;
      e.untried += r.sends === 0 && r.tries === 0 ? 1 : 0;
      out.set(key, e);
    }
  }
  return [...out.values()].sort((a, b) => b.climbs - a.climbs || a.key.localeCompare(b.key));
}

// Feedback on climbs: what climbers already give, per live climb.

export const FeedbackClimbSchema = z.object({
  id: z.string(), // the live climb
  setterClimbId: z.string().nullable(), // its setter climb, for the editor link
  wallName: z.string(),
  colorName: z.string().nullable(),
  hex: z.string(),
  hex2: z.string().nullable(),
  grade: z.number().nullable(), // as set
  consensus: z.number().nullable(), // climbers' locked grade
  votes: z.object({ harder: z.number(), asSet: z.number(), easier: z.number() }), // scout grade votes
  sends: z.number(),
  tries: z.number(),
  setterTags: z.array(z.string()),
  climberStyles: z.record(z.string(), z.number()), // style id -> climbers who tagged it
  reactions: z.record(z.string(), z.number()), // reaction kind -> count on sends of this climb
  setters: z.array(z.string()), // setter names (staff always see them; hide_setters is about climbers)
  mine: z.boolean(),
});
export type FeedbackClimb = z.infer<typeof FeedbackClimbSchema>;
export const SetterFeedbackSchema = z.object({ climbs: z.array(FeedbackClimbSchema) });
export type SetterFeedback = z.infer<typeof SetterFeedbackSchema>;

/** The climbers' read of a climb against its set grade: harder, easier or as set, from the consensus else the votes. */
export function feedbackLean(c: Pick<FeedbackClimb, 'grade' | 'consensus' | 'votes'>): 'harder' | 'easier' | 'as set' | null {
  if (c.grade != null && c.consensus != null) return c.consensus > c.grade ? 'harder' : c.consensus < c.grade ? 'easier' : 'as set';
  const { harder, asSet, easier } = c.votes;
  if (harder + asSet + easier === 0) return null;
  if (harder > asSet && harder > easier) return 'harder';
  if (easier > asSet && easier > harder) return 'easier';
  return 'as set';
}

// Engagement: the last 12 months from VEKT's own tables.

export const EngagementSchema = z.object({
  from: z.string(), // YYYY-MM, the first month
  to: z.string(), // YYYY-MM, this month
  months: z.array(z.object({ month: z.string(), activeClimbers: z.number(), visits: z.number(), sends: z.number(), tries: z.number() })),
  activeClimbers: z.number(), // distinct over the 12 months
  sendsByGrade: z.record(z.string(), z.number()), // "0".."17" or "none"
  liveClimbs: z.number(),
  untriedLive: z.number(), // live climbs nobody has sent or tried
});
export type Engagement = z.infer<typeof EngagementSchema>;

// CSV.

/** One CSV cell: quotes when needed, and a leading = + - @ made inert so a spreadsheet never runs it as a formula. */
export function csvCell(v: string | number | boolean | null | undefined): string {
  if (v == null) return '';
  let s = String(v);
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
/** A whole CSV file: one header row, then the rows; CRLF line ends, as spreadsheets expect. */
export const toCsv = (header: string[], rows: (string | number | boolean | null | undefined)[][]): string =>
  [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';

/** The report CSVs the export screen offers, by tab. */
export const REPORT_CSVS = ['setters', 'spread', 'climbs', 'feedback', 'engagement'] as const;
export type ReportCsv = (typeof REPORT_CSVS)[number];

// The gym info menu (KAYA's gym menu): a short list of links and text a gym wants climbers to find. Admins edit it.

export const MENU_KINDS = [
  { kind: 'hours', title: 'Hours & Info' },
  { kind: 'waiver', title: 'Waiver' },
  { kind: 'classes', title: 'Classes' },
  { kind: 'membership', title: 'Membership' },
  { kind: 'custom', title: 'Custom' },
] as const;
export type GymMenuKind = (typeof MENU_KINDS)[number]['kind'];

const menuTitle = z.string().trim().min(1).max(40);
/** A menu link: parses as a URL, is https, and has a dotted host (so not "localhost" and not "https://http://x"). */
export const isMenuUrl = (s: string): boolean => {
  try {
    const u = new URL(s);
    return u.protocol === 'https:' && u.hostname.includes('.') && !u.hostname.includes('%');
  } catch {
    return false;
  }
};
const MenuLinkSchema = z.object({ type: z.literal('link'), url: z.string().max(500).refine(isMenuUrl, 'Use a full web address starting with https://.') });
const MenuTextSchema = z.object({ type: z.literal('text'), text: z.string().min(1).max(2000) });
const MenuLeafSchema = z.discriminatedUnion('type', [MenuLinkSchema, MenuTextSchema]);
/** An entry of a submenu: a title and a link or text, one level deep. */
export const GymMenuEntrySchema = z.object({ title: menuTitle, body: MenuLeafSchema });
export const GymMenuItemSchema = z.object({
  id: z.string().min(1).max(64),
  kind: z.enum(['hours', 'waiver', 'classes', 'membership', 'custom']),
  title: menuTitle,
  body: z.discriminatedUnion('type', [MenuLinkSchema, MenuTextSchema, z.object({ type: z.literal('submenu'), items: z.array(GymMenuEntrySchema).min(1).max(10) })]),
});
export const GymMenuSchema = z.object({ items: z.array(GymMenuItemSchema).max(10) });
export type GymMenuEntry = z.infer<typeof GymMenuEntrySchema>;
export type GymMenuItem = z.infer<typeof GymMenuItemSchema>;
export type GymMenu = z.infer<typeof GymMenuSchema>;

// Contacts: the people who would receive a gym's automated reports. Admins only; the email is stored lower-case.

export const NewContactSchema = z.object({
  firstName: z.string().trim().min(1).max(40),
  lastName: z.string().trim().max(40),
  email: z.string().trim().toLowerCase().max(120).email(),
  role: z.string().trim().max(40),
});
export const ContactSchema = NewContactSchema.extend({ id: z.string().min(1).max(64) });
export const ContactsSchema = z.object({ contacts: z.array(ContactSchema) });
export type Contact = z.infer<typeof ContactSchema>;
export type NewContact = z.infer<typeof NewContactSchema>;
