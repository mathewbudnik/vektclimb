// Setter round 3, track C: what climbers see. Two gym settings (hide grades on new sets for N days, hide setter names)
// and the gym's saved choice of what a printed tag shows. The climber map's climb read calls `hiddenGradeSets`.
import { Hono } from 'hono';
import { ClimberViewSchema, gradesHidden, tagSettingsOf, TagSettingsSchema, type ClimberView, type ClimberViewRead } from '@vekt/shared';
import type { Env } from '../index';
import { body, gymOf, requireStaff } from './access';
import { localDay } from './assignment';
import { daysBetween } from './days';

export const climberViewRoutes = new Hono<{ Bindings: Env }>();

type Row = { hide_grades_days: number; hide_setters: number; tag_fields_json: string | null };

/** A gym's settings; a gym with no setter_gyms row has everything off. */
async function readView(db: D1Database, gymId: string): Promise<ClimberViewRead> {
  const r = await db.prepare('SELECT hide_grades_days, hide_setters, tag_fields_json FROM setter_gyms WHERE gym_id = ?').bind(gymId).first<Row>();
  const view: ClimberView = { hideGradesDays: r?.hide_grades_days ?? 0, hideSetters: r?.hide_setters === 1 };
  return { view, tags: tagSettingsOf(r?.tag_fields_json ?? null, view.hideSetters) };
}

climberViewRoutes.get('/gyms/:slug/climber-view', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id);
  return c.json(await readView(c.env.DB, gym.id));
});

/** Admins only: what climbers see is the gym's call. */
climberViewRoutes.put('/gyms/:slug/climber-view', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id, 'admin');
  const v = await body(c, ClimberViewSchema);
  await c.env.DB
    .prepare(
      `INSERT INTO setter_gyms (gym_id, hide_grades_days, hide_setters) VALUES (?, ?, ?)
       ON CONFLICT (gym_id) DO UPDATE SET hide_grades_days = excluded.hide_grades_days, hide_setters = excluded.hide_setters`,
    )
    .bind(gym.id, v.hideGradesDays, v.hideSetters ? 1 : 0)
    .run();
  return c.json(await readView(c.env.DB, gym.id));
});

/** Any setter may save what the gym's tags show: it is the crew's printing choice. */
climberViewRoutes.put('/gyms/:slug/tag-settings', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id);
  const t = await body(c, TagSettingsSchema);
  await c.env.DB
    .prepare(
      `INSERT INTO setter_gyms (gym_id, tag_fields_json) VALUES (?, ?)
       ON CONFLICT (gym_id) DO UPDATE SET tag_fields_json = excluded.tag_fields_json`,
    )
    .bind(gym.id, JSON.stringify(t))
    .run();
  return c.json(await readView(c.env.DB, gym.id));
});

/** Whether the gym hides setter names from climbers (and from printed tags). */
export async function hidesSetters(db: D1Database, gymId: string): Promise<boolean> {
  const r = await db.prepare('SELECT hide_setters FROM setter_gyms WHERE gym_id = ?').bind(gymId).first<{ hide_setters: number }>();
  return r?.hide_setters === 1;
}

/**
 * For the climber map's climb read: a test for whether a live set's grades are hidden right now. A set's age is whole
 * days in the gym's zone since it went up (`sets.started_at`); with "7 days" a set is hidden on its first seven days and
 * shown from the eighth. Null when the gym hides nothing, so the map does no work.
 */
export async function hiddenGradeSets(db: D1Database, gymId: string, now: number): Promise<((setStartedAt: number) => boolean) | null> {
  let r: { hide_grades_days: number; timezone: string } | null;
  try {
    r = await db
      .prepare('SELECT sg.hide_grades_days, g.timezone FROM setter_gyms sg JOIN gyms g ON g.id = sg.gym_id WHERE sg.gym_id = ?')
      .bind(gymId)
      .first<{ hide_grades_days: number; timezone: string }>();
  } catch (err) {
    console.error(`hidden grades unreadable for gym ${gymId}`, err); // the map still loads, with grades (0047 not applied?)
    return null;
  }
  if (!r || r.hide_grades_days === 0) return null;
  const days = r.hide_grades_days;
  const today = localDay(now, r.timezone);
  return (startedAt) => gradesHidden(days, daysBetween(localDay(startedAt, r.timezone), today));
}
