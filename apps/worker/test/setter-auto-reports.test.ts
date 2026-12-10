// Automated reports with sending off: period maths, the run page, one run per config and period, and admin-only routes.
import { beforeEach, describe, expect, it } from 'vitest';
import type { SetterReportSettersPlus } from '@vekt/shared';
import { buildRunHtml, makeDueRuns, periodBefore } from '../src/setter/autoReports';
import { noonOn } from '../src/setter/day';
import { owner, setterFixture, type SetterFixture } from './setter-fixture';

const API = '/api/setter';
const ZONE = 'America/Chicago';
let f: SetterFixture;
let cookie: string;

beforeEach(async () => {
  f = setterFixture();
  cookie = (await owner(f)).cookie;
});

const contact = (id: string, gym = 'sst') =>
  f.db.prepare(`insert into setter_contacts (id, gym_id, first_name, last_name, email, role, created_at) values (?, ?, 'A', '', ?, '', 0)`).run(id, gym, `${id}@x.test`);
const create = (body: unknown, as = cookie) => f.call('POST', `${API}/gyms/sst/auto-reports`, body, as);
const list = async (as = cookie) => (await (await f.call('GET', `${API}/gyms/sst/auto-reports`, undefined, as)).json()).configs;
const runs = () => f.db.prepare('select config_id, period_start, period_end, sent_at, send_note from setter_report_runs').all() as { config_id: string; period_start: string; period_end: string; sent_at: number | null; send_note: string | null }[];
const NOW = Date.parse('2026-12-09T18:00:00Z');

const report = (over: Partial<SetterReportSettersPlus> = {}): SetterReportSettersPlus => ({ from: '2026-11-01', to: '2026-11-30', total: 0, runByVekt: true, setters: [], ...over });

describe('periodBefore', () => {
  it('is the last complete month or quarter', () => {
    expect(periodBefore('2026-12-09', 'month')).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(periodBefore('2026-12-09', 'quarter')).toEqual({ from: '2026-07-01', to: '2026-09-30' });
    expect(periodBefore('2026-01-15', 'quarter')).toEqual({ from: '2025-10-01', to: '2025-12-31' });
    expect(periodBefore('2026-03-01', 'month')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(periodBefore('2026-01-01', 'month')).toEqual({ from: '2025-12-01', to: '2025-12-31' });
  });
});

describe('buildRunHtml', () => {
  const setter = { staffId: 's', name: '<b>Bo</b>', climbs: 4, sets: 2, gems: 1, grades: { '3': 3, '4': 1, none: 5 }, styles: {}, walls: 2, perSet: 2, topColor: { name: 'Red', hex: '#ff0000', count: 3 } };

  it('escapes names and shows the totals', () => {
    const html = buildRunHtml('Momentum <SST>', '2026-11-01', '2026-11-30', report({ total: 4, setters: [setter] }), 3);
    expect(html).not.toContain('<b>Bo</b>');
    expect(html).toContain('&lt;b&gt;Bo&lt;/b&gt;');
    expect(html).toContain('Momentum &lt;SST&gt;');
    expect(html).toContain('Nov 1 – Nov 30, 2026');
    expect(html).toContain('V3');
    expect(html).toContain('Red');
    expect(html).not.toContain('No climbs were set');
  });

  it('says so when no climbs were set', () => {
    expect(buildRunHtml('SST', '2026-11-01', '2026-11-30', report(), 0)).toContain('No climbs were set in this period.');
  });
});

describe('makeDueRuns', () => {
  it('makes one run per config and period, however often it runs, even with no climbs', async () => {
    const res = await create({ name: 'Monthly', period: 'month', contactIds: [] });
    expect(res.status).toBe(200);
    await create({ name: 'Quarterly', period: 'quarter', contactIds: [] });
    await makeDueRuns(f.env, NOW);
    await makeDueRuns(f.env, NOW);
    const made = runs();
    expect(made.map((r) => r.period_start).sort()).toEqual(['2026-07-01', '2026-11-01']);
    const html = f.db.prepare('select html from setter_report_runs where period_start = ?').get('2026-11-01') as { html: string };
    expect(html.html).toContain('No climbs were set in this period.');
  });

  it('keeps one run when the tick and Make it now race', async () => {
    const made = await (await create({ name: 'Monthly', period: 'month', contactIds: [] })).json();
    const [a, b] = await Promise.all([makeDueRuns(f.env, Date.now()), f.call('POST', `${API}/auto-reports/${made.id}/run`, undefined, cookie)]);
    expect(a).toBeUndefined();
    expect(b.status).toBe(200);
    expect(runs()).toHaveLength(1);
    expect(runs()[0]!.send_note).toBe('email_off');
  });

  it('leaves sent_at empty and notes email_off while REPORT_EMAIL is unset, and no_sender when it is on', async () => {
    await create({ name: 'Monthly', period: 'month', contactIds: [] });
    await makeDueRuns(f.env, NOW);
    expect(runs()[0]).toMatchObject({ sent_at: null, send_note: 'email_off' });
    f.db.exec('delete from setter_report_runs');
    f.env.REPORT_EMAIL = 'on';
    await makeDueRuns(f.env, NOW);
    expect(runs()[0]).toMatchObject({ sent_at: null, send_note: 'no_sender' });
  });

  it('counts the climbs set in the period', async () => {
    f.db.prepare(`insert into setter_staff (id, gym_id, email, name, role, added_at) values ('st', 'sst', 'st@x.test', 'Sam', 'setter', 0)`).run();
    f.db.prepare(`insert into setter_sets (id, gym_id, wall_id, name, set_date, status, created_at) values ('s1', 'sst', 'w1', 's1', ?, 'past', 0)`).run(noonOn('2026-11-10', ZONE));
    f.db
      .prepare(`insert into setter_climbs (id, set_id, wall_id, grade, setter_ids_json, tags_json, gem, created_at, updated_at) values ('c1', 's1', 'w1', 5, '["st"]', '[]', 0, 0, 0)`)
      .run();
    await create({ name: 'Monthly', period: 'month', contactIds: [] });
    await makeDueRuns(f.env, NOW);
    const { html } = f.db.prepare('select html from setter_report_runs').get() as { html: string };
    expect(html).toContain('Sam');
    expect(html).toContain('V5');
    expect(html).not.toContain('No climbs were set');
  });
});

describe('auto report routes', () => {
  it('reads empty for a gym with no configs', async () => {
    expect(await list()).toEqual([]);
  });

  it('creates, lists with contacts and runs, edits and deletes with its runs', async () => {
    contact('k1');
    contact('k2');
    const made = await (await create({ name: 'Monthly', period: 'month', contactIds: ['k1', 'k2', 'k1'] })).json();
    expect(made.id).toBeTruthy();
    const run = await (await f.call('POST', `${API}/auto-reports/${made.id}/run`, undefined, cookie)).json();
    expect(run.sent).toBe(false);
    expect(run.sendNote).toBe('email_off');
    const again = await (await f.call('POST', `${API}/auto-reports/${made.id}/run`, undefined, cookie)).json();
    expect(again.id).toBe(run.id);
    expect(runs()).toHaveLength(1);

    let [cfg] = await list();
    expect(cfg.contactIds.sort()).toEqual(['k1', 'k2']);
    expect(cfg.runs).toHaveLength(1);
    expect(cfg.runs[0]).toMatchObject({ id: run.id, sent: false, sendNote: 'email_off' });

    expect((await f.call('PUT', `${API}/auto-reports/${made.id}`, { name: 'Quarterly', period: 'quarter', contactIds: ['k2'] }, cookie)).status).toBe(200);
    [cfg] = await list();
    expect(cfg).toMatchObject({ name: 'Quarterly', period: 'quarter', contactIds: ['k2'] });

    const page = await (await f.call('GET', `${API}/auto-report-runs/${run.id}`, undefined, cookie)).json();
    expect(page.html).toContain('<html');

    expect((await f.call('DELETE', `${API}/auto-reports/${made.id}`, undefined, cookie)).status).toBe(200);
    expect(await list()).toEqual([]);
    expect(runs()).toEqual([]);
    expect(f.db.prepare('select count(*) as n from setter_report_config_contacts').get()).toEqual({ n: 0 });
  });

  it('refuses a contact from another gym or one that is not there with 400 bad_contact', async () => {
    f.db.prepare(`insert into gyms (id, slug, name, timezone, lat, lng, open_hours_json, config_json) values ('other', 'other', 'Other', 'America/Chicago', 0, 0, '{}', '{}')`).run();
    contact('foreign', 'other');
    const res = await create({ name: 'X', period: 'month', contactIds: ['foreign'] });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'bad_contact' });
    contact('k1');
    const made = await (await create({ name: 'X', period: 'month', contactIds: ['k1'] })).json();
    expect((await f.call('PUT', `${API}/auto-reports/${made.id}`, { name: 'X', period: 'month', contactIds: ['nope'] }, cookie)).status).toBe(400);
  });

  it('refuses a bad period or an empty name', async () => {
    expect((await create({ name: 'X', period: 'week', contactIds: [] })).status).toBe(400);
    expect((await create({ name: ' ', period: 'month', contactIds: [] })).status).toBe(400);
  });

  it('keeps a setter out of every route', async () => {
    const made = await (await create({ name: 'Monthly', period: 'month', contactIds: [] })).json();
    const run = await (await f.call('POST', `${API}/auto-reports/${made.id}/run`, undefined, cookie)).json();
    const s = await f.signIn('Sam');
    f.addStaff(s.email, 'setter');
    const body = { name: 'X', period: 'month', contactIds: [] };
    expect((await f.call('GET', `${API}/gyms/sst/auto-reports`, undefined, s.cookie)).status).toBe(403);
    expect((await create(body, s.cookie)).status).toBe(403);
    expect((await f.call('PUT', `${API}/auto-reports/${made.id}`, body, s.cookie)).status).toBe(403);
    expect((await f.call('DELETE', `${API}/auto-reports/${made.id}`, undefined, s.cookie)).status).toBe(403);
    expect((await f.call('POST', `${API}/auto-reports/${made.id}/run`, undefined, s.cookie)).status).toBe(403);
    expect((await f.call('GET', `${API}/auto-report-runs/${run.id}`, undefined, s.cookie)).status).toBe(403);
  });

  it('answers 404 for a config or run that is not there', async () => {
    expect((await f.call('POST', `${API}/auto-reports/nope/run`, undefined, cookie)).status).toBe(404);
    expect((await f.call('GET', `${API}/auto-report-runs/nope`, undefined, cookie)).status).toBe(404);
  });
});
