// Automated reports, sending off. A head setter picks monthly or quarterly and who gets it; the worker keeps one stored
// run per finished period. Nothing is emailed: there is no provider, so a run stays unsent with a note saying why.
import { Hono } from 'hono';
import { NewAutoReportSchema, rangeLabel, realGymSql, type AutoReportConfig, type ReportPeriod, type ReportRun, type SetterReportSettersPlus } from '@vekt/shared';
import type { Env } from '../index';
import { body, fail, gymOf, requireStaff, type C, type GymRef } from './access';
import { localDay } from './assignment';
import { noonOn } from './day';
import { daysBetween } from './days';
import { settersReport } from './reports';

export const autoReportsRoutes = new Hono<{ Bindings: Env }>();

const pad = (n: number) => String(n).padStart(2, '0');

/** The last complete calendar month or quarter before `today` (YYYY-MM-DD). Quarters start in Jan, Apr, Jul and Oct. */
export function periodBefore(today: string, period: ReportPeriod): { from: string; to: string } {
  const [y = 0, m = 1] = today.split('-').map(Number);
  const span = period === 'month' ? 1 : 3;
  const thisStart = period === 'month' ? m - 1 : Math.floor((m - 1) / 3) * 3; // zero-based month the current period began
  const start = thisStart - span;
  const year = y + Math.floor(start / 12);
  const month = ((start % 12) + 12) % 12;
  const last = new Date(Date.UTC(year, month + span, 0)); // day 0 of the next month: the period's last day
  return { from: `${year}-${pad(month + 1)}-01`, to: last.toISOString().slice(0, 10) };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const HEX = /^#[0-9a-f]{3,8}$/i;

/** The page a run keeps: self-contained, inline styles, every name escaped. `wallsSet` is the distinct walls set on, when known. */
export function buildRunHtml(gymName: string, from: string, to: string, report: SetterReportSettersPlus, wallsSet?: number): string {
  const grades: Record<string, number> = {};
  for (const s of report.setters) for (const [g, n] of Object.entries(s.grades)) if (g !== 'none') grades[g] = (grades[g] ?? 0) + n;
  const topGrade = Object.entries(grades).sort((a, b) => b[1] - a[1] || Number(a[0]) - Number(b[0]))[0];
  const topColor = report.setters.flatMap((s) => (s.topColor ? [s.topColor] : [])).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))[0];
  const stat = (label: string, value: string) => `<div style="border:1px solid #d8d8dc;border-radius:10px;padding:10px 14px"><div style="font-size:12px;color:#5c5c66">${esc(label)}</div><div style="font-size:20px;font-weight:600">${value}</div></div>`;
  const stats = [
    stat('Climbs set', String(report.total)),
    wallsSet == null ? '' : stat('Walls set', String(wallsSet)),
    stat('Setters', String(report.setters.length)),
    topGrade ? stat('Most-set grade', `V${esc(topGrade[0])}`) : '',
    topColor ? stat('Most-set colour', `${HEX.test(topColor.hex) ? `<span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:${topColor.hex};margin-right:6px"></span>` : ''}${esc(topColor.name)}`) : '',
  ].join('');
  const cell = 'padding:8px 10px;border-bottom:1px solid #e6e6ea;text-align:';
  const rows = report.setters
    .map((s) => `<tr><td style="${cell}left">${esc(s.name)}</td><td style="${cell}right">${s.climbs}</td><td style="${cell}right">${s.gems}</td><td style="${cell}right">${s.sets}</td></tr>`)
    .join('');
  const table = `<table style="width:100%;border-collapse:collapse;font-size:15px"><thead><tr><th style="${cell}left">Setter</th><th style="${cell}right">Climbs</th><th style="${cell}right">Gems</th><th style="${cell}right">Sets</th></tr></thead><tbody>${rows}</tbody></table>`;
  const content = report.total === 0 ? '<p style="font-size:16px">No climbs were set in this period.</p>' : `<div style="display:flex;flex-wrap:wrap;gap:10px;margin:16px 0">${stats}</div>${table}`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(gymName)} report</title></head><body style="margin:0;padding:24px;font-family:-apple-system,Helvetica,Arial,sans-serif;color:#121214;background:#fff"><h1 style="font-size:22px;margin:0">${esc(gymName)}</h1><p style="margin:4px 0 0;color:#5c5c66">${esc(rangeLabel(from, to))}</p>${content}</body></html>`;
}

type RunRow = { id: string; period_start: string; period_end: string; created_at: number; sent_at: number | null; send_note: string | null };
const runOut = (r: RunRow): ReportRun => ({ id: r.id, from: r.period_start, to: r.period_end, createdAt: r.created_at, sent: r.sent_at != null, sendNote: r.send_note });
const RUN_COLS = 'id, period_start, period_end, created_at, sent_at, send_note';

/** Email is off. With the switch on there is still no provider wired, so the run stays unsent and says so. */
export async function sendRun(env: Env, run: { id: string }): Promise<void> {
  const note = noteFor(env);
  await env.DB.prepare('UPDATE setter_report_runs SET send_note = ? WHERE id = ? AND sent_at IS NULL').bind(note, run.id).run();
}

/** Distinct walls with a climb set in the range (days in the gym's zone). */
async function wallsSetIn(db: D1Database, gym: GymRef, from: string, to: string): Promise<number> {
  const lo = noonOn(from, gym.timezone) - 36 * 3_600_000;
  const hi = noonOn(to, gym.timezone) + 36 * 3_600_000;
  const { results } = await db
    .prepare(
      `SELECT sc.wall_id, sc.date_set, ss.set_date FROM setter_climbs sc JOIN setter_sets ss ON ss.id = sc.set_id
       WHERE ss.gym_id = ? AND ss.status IN ('current', 'past') AND ss.deleted_at IS NULL AND sc.deleted_at IS NULL
         AND coalesce(sc.date_set, ss.set_date) BETWEEN ? AND ?`,
    )
    .bind(gym.id, lo, hi)
    .all<{ wall_id: string; date_set: number | null; set_date: number }>();
  const walls = new Set<string>();
  for (const r of results) {
    const day = localDay(r.date_set ?? r.set_date, gym.timezone);
    if (day >= from && day <= to) walls.add(r.wall_id);
  }
  return walls.size;
}

type ConfigRow = { id: string; gym_id: string; name: string; period: ReportPeriod };

/** A run is made once the period has been over this many full days in the gym's zone, so a set published a day late is in it. */
export const REPORT_WAIT_DAYS = 2;

const noteFor = (env: Env) => (env.REPORT_EMAIL === 'on' ? 'no_sender' : 'email_off');

async function isRunByVekt(db: D1Database, gymId: string): Promise<boolean> {
  const sg = await db.prepare('SELECT run_by_vekt FROM setter_gyms WHERE gym_id = ?').bind(gymId).first<{ run_by_vekt: number }>();
  return sg?.run_by_vekt === 1;
}

/**
 * The config's run for the last finished period, made when missing; with `remake` an existing one is rebuilt in place. The
 * unique index keeps one row when two callers race, and the row carries its send note from the moment it exists. Null when
 * the config was removed meanwhile.
 */
async function ensureRun(env: Env, gym: GymRef, cfg: ConfigRow, now: number, remake = false): Promise<{ run: RunRow; remade: boolean } | null> {
  const { from, to } = periodBefore(localDay(now, gym.timezone), cfg.period);
  const find = () => env.DB.prepare(`SELECT ${RUN_COLS} FROM setter_report_runs WHERE config_id = ? AND period_start = ? AND period_end = ?`).bind(cfg.id, from, to).first<RunRow>();
  const existing = await find();
  if (existing && !remake) return { run: existing, remade: false };
  const html = buildRunHtml(gym.name, from, to, await settersReport(env.DB, gym, from, to), await wallsSetIn(env.DB, gym, from, to));
  if (existing) {
    await env.DB.prepare('UPDATE setter_report_runs SET html = ?, sent_at = NULL, send_note = NULL WHERE id = ?').bind(html, existing.id).run();
    await sendRun(env, existing);
    const run = await find();
    return run ? { run, remade: true } : null;
  }
  const id = crypto.randomUUID();
  try {
    const ins = await env.DB
      .prepare('INSERT OR IGNORE INTO setter_report_runs (id, config_id, period_start, period_end, html, created_at, send_note) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(id, cfg.id, from, to, html, Date.now(), noteFor(env))
      .run();
    if (ins.meta.changes > 0) await sendRun(env, { id }); // only the insert that won
  } catch (err) {
    if (await env.DB.prepare('SELECT 1 FROM setter_report_configs WHERE id = ?').bind(cfg.id).first()) throw err;
  }
  const run = await find();
  return run ? { run, remade: false } : null;
}

/** The ten-minute tick: every config whose last finished period has been over for REPORT_WAIT_DAYS and has no run gets one. Gyms still on Plastic have no sets to report and are skipped. A config that fails doesn't stop the rest. */
export async function makeDueRuns(env: Env, now: number): Promise<void> {
  const { results } = await env.DB
    .prepare(
      `SELECT c.id, c.gym_id, c.name, c.period, g.slug, g.name AS gym_name, g.timezone FROM setter_report_configs c
       JOIN gyms g ON g.id = c.gym_id JOIN setter_gyms sg ON sg.gym_id = c.gym_id AND sg.run_by_vekt = 1
       WHERE ${realGymSql('g.slug')}`, // never for a practice copy
    )
    .all<ConfigRow & { slug: string; gym_name: string; timezone: string }>();
  for (const r of results) {
    try {
      const today = localDay(now, r.timezone);
      if (daysBetween(periodBefore(today, r.period).to, today) <= REPORT_WAIT_DAYS) continue;
      await ensureRun(env, { id: r.gym_id, slug: r.slug, name: r.gym_name, timezone: r.timezone }, r, now);
    } catch (err) {
      console.error(`automated report ${r.id} failed`, err); // the next tick retries
    }
  }
}

/** The config, 404 when missing, and the caller must be an admin at its gym. */
async function ownConfig(c: C, id: string): Promise<{ cfg: ConfigRow; gym: GymRef }> {
  const cfg = await c.env.DB.prepare('SELECT id, gym_id, name, period FROM setter_report_configs WHERE id = ?').bind(id).first<ConfigRow>();
  if (!cfg) return fail(c, 404, 'report_not_found');
  await requireStaff(c, cfg.gym_id, 'admin');
  const gym = await c.env.DB.prepare('SELECT id, slug, name, timezone FROM gyms WHERE id = ?').bind(cfg.gym_id).first<GymRef>();
  return { cfg, gym: gym! };
}

/** The ids de-duplicated; every one must be a contact of this gym. */
async function checkedContacts(c: C, gymId: string, ids: string[]): Promise<string[]> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return unique;
  const marks = unique.map(() => '?').join(',');
  const row = await c.env.DB.prepare(`SELECT count(*) AS n FROM setter_contacts WHERE gym_id = ? AND id IN (${marks})`).bind(gymId, ...unique).first<{ n: number }>();
  if (row?.n !== unique.length) return fail(c, 400, 'bad_contact');
  return unique;
}

autoReportsRoutes.get('/gyms/:slug/auto-reports', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id, 'admin');
  const db = c.env.DB;
  const { results: cfgs } = await db.prepare('SELECT id, name, period FROM setter_report_configs WHERE gym_id = ? ORDER BY created_at, id').bind(gym.id).all<{ id: string; name: string; period: ReportPeriod }>();
  const { results: links } = await db
    .prepare('SELECT l.config_id, l.contact_id FROM setter_report_config_contacts l JOIN setter_report_configs c ON c.id = l.config_id WHERE c.gym_id = ?')
    .bind(gym.id)
    .all<{ config_id: string; contact_id: string }>();
  const { results: made } = await db
    .prepare(`SELECT r.config_id, r.id, r.period_start, r.period_end, r.created_at, r.sent_at, r.send_note FROM setter_report_runs r JOIN setter_report_configs c ON c.id = r.config_id WHERE c.gym_id = ? ORDER BY r.period_start DESC, r.id`)
    .bind(gym.id)
    .all<RunRow & { config_id: string }>();
  const configs: AutoReportConfig[] = cfgs.map((k) => ({
    id: k.id,
    name: k.name,
    period: k.period,
    contactIds: links.filter((l) => l.config_id === k.id).map((l) => l.contact_id),
    runs: made.filter((r) => r.config_id === k.id).map(runOut),
  }));
  return c.json({ configs });
});

autoReportsRoutes.post('/gyms/:slug/auto-reports', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id, 'admin');
  const n = await body(c, NewAutoReportSchema);
  const contactIds = await checkedContacts(c, gym.id, n.contactIds);
  const id = crypto.randomUUID();
  const db = c.env.DB;
  await db.batch([
    db.prepare('INSERT INTO setter_report_configs (id, gym_id, name, period, created_at) VALUES (?, ?, ?, ?, ?)').bind(id, gym.id, n.name, n.period, Date.now()),
    ...contactIds.map((k) => db.prepare('INSERT INTO setter_report_config_contacts (config_id, contact_id) VALUES (?, ?)').bind(id, k)),
  ]);
  return c.json({ id, name: n.name, period: n.period, contactIds, runs: [] });
});

autoReportsRoutes.put('/auto-reports/:id', async (c) => {
  const { cfg } = await ownConfig(c, c.req.param('id'));
  const n = await body(c, NewAutoReportSchema);
  const contactIds = await checkedContacts(c, cfg.gym_id, n.contactIds);
  const db = c.env.DB;
  await db.batch([
    db.prepare('UPDATE setter_report_configs SET name = ?, period = ? WHERE id = ?').bind(n.name, n.period, cfg.id),
    db.prepare('DELETE FROM setter_report_config_contacts WHERE config_id = ?').bind(cfg.id),
    ...contactIds.map((k) => db.prepare('INSERT INTO setter_report_config_contacts (config_id, contact_id) VALUES (?, ?)').bind(cfg.id, k)),
  ]);
  return c.json({ id: cfg.id, name: n.name, period: n.period, contactIds });
});

autoReportsRoutes.delete('/auto-reports/:id', async (c) => {
  const { cfg } = await ownConfig(c, c.req.param('id'));
  const db = c.env.DB;
  await db.batch([
    db.prepare('DELETE FROM setter_report_runs WHERE config_id = ?').bind(cfg.id),
    db.prepare('DELETE FROM setter_report_config_contacts WHERE config_id = ?').bind(cfg.id),
    db.prepare('DELETE FROM setter_report_configs WHERE id = ?').bind(cfg.id),
  ]);
  return c.json({ ok: true });
});

autoReportsRoutes.post('/auto-reports/:id/run', async (c) => {
  const { cfg, gym } = await ownConfig(c, c.req.param('id'));
  if (!(await isRunByVekt(c.env.DB, gym.id))) return fail(c, 409, 'not_run_by_vekt');
  const made = await ensureRun(c.env, gym, cfg, Date.now(), true);
  if (!made) return fail(c, 404, 'not_found');
  return c.json({ ...runOut(made.run), remade: made.remade });
});

autoReportsRoutes.get('/auto-report-runs/:id', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const row = await c.env.DB
    .prepare('SELECT r.html, k.gym_id FROM setter_report_runs r JOIN setter_report_configs k ON k.id = r.config_id WHERE r.id = ?')
    .bind(c.req.param('id'))
    .first<{ html: string; gym_id: string }>();
  if (!row) return fail(c, 404, 'run_not_found');
  await requireStaff(c, row.gym_id, 'admin');
  return c.json({ html: row.html });
});
