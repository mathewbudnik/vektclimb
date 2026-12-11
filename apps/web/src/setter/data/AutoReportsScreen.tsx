// /setter/$gym/auto-reports (admins): a monthly or quarterly report for the gym, who it is for, and the runs the worker
// has kept. Email sending is off, so a run is only made and kept here.
import { Link, useParams } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { rangeLabel, type AutoReportConfig, type Contact, type NewAutoReport, type ReportPeriod, type ReportRun } from '@vekt/shared';
import { SetterError, useSetterGym } from '../api';
import { DATA_KEYS, addAutoReport, makeReportNow, removeAutoReport, saveAutoReport, useAutoReports, useContacts, useRunHtml } from '../apiData';
import { Field, chip, chipTall, input } from '../fields';
import { Note, SetterShell, primary } from '../SetterShell';

const BLANK: NewAutoReport = { name: '', period: 'month', contactIds: [] };
const PERIOD_LABEL: Record<ReportPeriod, string> = { month: 'Monthly', quarter: 'Quarterly' };
const countLabel = (n: number) => `${n} ${n === 1 ? 'contact' : 'contacts'}`;

/** What the screen says when a save fails. */
export function autoReportError(e: unknown): string {
  if (e instanceof SetterError && e.status === 400 && e.code === 'bad_contact') return 'One of those contacts is no longer there. Reload and pick again.';
  if (e instanceof SetterError && e.code === 'not_run_by_vekt') return 'This gym’s sets still come from Plastic, so there’s nothing to report yet.';
  if (e instanceof SetterError && e.status === 404) return 'That report is gone. Reload the page.';
  return 'That didn’t save. Try again.';
}

function ReportFields({ value, onChange, contacts, onSubmit, busy, submitLabel, onCancel, error }: {
  value: NewAutoReport;
  onChange: (v: NewAutoReport) => void;
  contacts: Contact[];
  onSubmit: () => void;
  busy: boolean;
  submitLabel: string;
  onCancel?: () => void;
  error: string | null;
}) {
  const toggle = (id: string) => onChange({ ...value, contactIds: value.contactIds.includes(id) ? value.contactIds.filter((x) => x !== id) : [...value.contactIds, id] });
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (value.name.trim() && !busy) onSubmit(); }}>
      <Field label="Name"><input className={input} maxLength={60} value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} /></Field>
      <fieldset className="flex flex-col gap-1">
        <legend className="pb-1 text-[15px] font-semibold">How often</legend>
        <div className="flex gap-2">
          {(['month', 'quarter'] as const).map((p) => (
            <button key={p} type="button" className={chip} aria-pressed={value.period === p} onClick={() => onChange({ ...value, period: p })}>{PERIOD_LABEL[p]}</button>
          ))}
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-1">
        <legend className="pb-1 text-[15px] font-semibold">Who gets it</legend>
        {contacts.map((k) => (
          <label key={k.id} className="flex min-h-11 items-center gap-3 text-[16px]">
            <input type="checkbox" className="size-5" checked={value.contactIds.includes(k.id)} onChange={() => toggle(k.id)} />
            {`${k.firstName} ${k.lastName}`.trim()} <span className="text-fg-muted">{k.email}</span>
          </label>
        ))}
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={primary} disabled={busy || !value.name.trim()}>{submitLabel}</button>
        {onCancel && <button type="button" className={chipTall} onClick={onCancel}>Cancel</button>}
      </div>
      {error && <p className="text-[15px] text-ink-vermilion-text" role="alert">{error}</p>}
    </form>
  );
}

/** A run's page, as the worker built it. The sandbox runs no scripts and gives the page no access to the app. */
export function RunPage({ html }: { html: string }) {
  return <iframe title="Report" sandbox="" srcDoc={html} className="h-[70vh] w-full rounded-xl border border-hair bg-white" />;
}

function RunRow({ run }: { run: ReportRun }) {
  const [open, setOpen] = useState(false);
  const page = useRunHtml(open ? run.id : null);
  return (
    <li className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[15px]">{rangeLabel(run.from, run.to)} <span className="text-fg-muted">· {run.sent ? 'Emailed' : 'Not emailed'}</span></p>
        <button type="button" className={chipTall} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Close' : 'Open'}</button>
      </div>
      {open && (page.data != null ? <RunPage html={page.data} /> : <p className="text-[15px] text-fg-muted">{page.isError ? 'The report didn’t load.' : 'Loading…'}</p>)}
    </li>
  );
}

function ConfigRow({ slug, config, contacts }: { slug: string; config: AutoReportConfig; contacts: Contact[] }) {
  const qc = useQueryClient();
  const [mode, setMode] = useState<'view' | 'edit' | 'confirm'>('view');
  const [draft, setDraft] = useState<NewAutoReport>(config);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const run = async (job: () => Promise<unknown>, done: () => void) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await job();
      await qc.invalidateQueries({ queryKey: DATA_KEYS.autoReports(slug) });
      done();
    } catch (e) {
      setError(autoReportError(e));
    } finally {
      setBusy(false);
    }
  };
  if (mode === 'edit') {
    return (
      <li className="rounded-xl border border-hair p-3">
        <ReportFields value={draft} onChange={setDraft} contacts={contacts} busy={busy} error={error} submitLabel="Save" onCancel={() => { setMode('view'); setError(null); }}
          onSubmit={() => run(() => saveAutoReport(config.id, draft), () => setMode('view'))} />
      </li>
    );
  }
  return (
    <li className="flex flex-col gap-3 rounded-xl border border-hair p-3">
      <div>
        <p className="text-[16px] font-semibold">{config.name}</p>
        <p className="text-[15px] text-fg-muted">{PERIOD_LABEL[config.period]} · {countLabel(config.contactIds.length)}</p>
      </div>
      {config.runs.length === 0 ? (
        <p className="text-[15px] text-fg-muted">No reports made yet.</p>
      ) : (
        <ul className="flex flex-col gap-2">{config.runs.map((r) => <RunRow key={r.id} run={r} />)}</ul>
      )}
      {mode === 'confirm' ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-[15px]">Remove {config.name} and its past reports?</p>
          <button type="button" className={chipTall} disabled={busy} onClick={() => run(() => removeAutoReport(config.id), () => undefined)}>Yes, remove</button>
          <button type="button" className={chipTall} onClick={() => setMode('view')}>Keep</button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={chipTall} disabled={busy} onClick={() => run(async () => { const r = await makeReportNow(config.id); setNotice(r.remade ? 'Remade.' : 'Made.'); }, () => undefined)}>Make it now</button>
          <button type="button" className={chipTall} aria-label={`Edit ${config.name}`} onClick={() => { setDraft(config); setMode('edit'); }}>Edit</button>
          <button type="button" className={chipTall} aria-label={`Remove ${config.name}`} onClick={() => setMode('confirm')}>Remove</button>
        </div>
      )}
      {notice && <p className="text-[15px] text-fg-muted" role="status">{notice}</p>}
      {error && <p className="text-[15px] text-ink-vermilion-text" role="alert">{error}</p>}
    </li>
  );
}

const linkClass = 'font-semibold underline';

/** `contactsLink` is the in-app link the screen passes; the plain anchor is the fallback outside the router. */
export function AutoReportsView({ slug, configs, contacts, contactsLink }: { slug: string; configs: AutoReportConfig[]; contacts: Contact[]; contactsLink?: ReactNode }) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<NewAutoReport>(BLANK);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const add = async () => {
    setBusy(true);
    setError(null);
    try {
      await addAutoReport(slug, draft);
      await qc.invalidateQueries({ queryKey: DATA_KEYS.autoReports(slug) });
      setDraft(BLANK);
    } catch (e) {
      setError(autoReportError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col gap-5 px-4 py-5 lg:max-w-xl lg:px-8">
      <p className="rounded-xl border border-hair bg-surface-muted p-3 text-[15px]">Email sending is off. Reports are made and kept here, but nobody is emailed yet.</p>
      {configs.length === 0 ? (
        <p className="text-[15px] text-fg-muted">No automated reports yet.</p>
      ) : (
        <ul className="flex flex-col gap-3">{configs.map((c) => <ConfigRow key={c.id} slug={slug} config={c} contacts={contacts} />)}</ul>
      )}
      <section className="flex flex-col gap-3">
        <h2 className="text-[16px] font-semibold">Add an automated report</h2>
        {contacts.length === 0 ? (
          <p className="text-[15px]">
            Add contacts first. {contactsLink ?? <a href={`/setter/${slug}/contacts`} className={linkClass}>Go to Contacts</a>}
          </p>
        ) : (
          <ReportFields value={draft} onChange={setDraft} contacts={contacts} busy={busy} error={error} submitLabel="Add" onSubmit={add} />
        )}
      </section>
    </div>
  );
}

export function AutoReportsScreen() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const gym = useSetterGym(slug);
  const reports = useAutoReports(slug);
  const contacts = useContacts(slug);
  const title = 'Automated reports';
  if (gym.isPending) return <SetterShell title={title}><Note>Loading…</Note></SetterShell>;
  if (!gym.data) return <SetterShell title={title}><Note>You don’t have access to this gym, or it doesn’t exist.</Note></SetterShell>;
  const shell = { slug: gym.data.slug, name: gym.data.name, role: gym.data.role };
  if (gym.data.role !== 'admin') return <SetterShell gym={shell} title={title}><Note>Only admins can see the automated reports.</Note></SetterShell>;
  if (reports.isPending || contacts.isPending) return <SetterShell gym={shell} title={title}><Note>Loading…</Note></SetterShell>;
  if (!reports.data || !contacts.data) return <SetterShell gym={shell} title={title}><Note>The reports didn’t load. Reload and try again.</Note></SetterShell>;
  return (
    <SetterShell gym={shell} title={title}>
      <AutoReportsView slug={slug} configs={reports.data} contacts={contacts.data}
        contactsLink={<Link to={`/setter/${slug}/contacts`} className={linkClass}>Go to Contacts</Link>} />
    </SetterShell>
  );
}
