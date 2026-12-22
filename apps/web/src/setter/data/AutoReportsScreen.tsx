// /setter/$gym/auto-reports (admins): a monthly or quarterly report for the gym, who it is for, and the runs the worker
// has kept. Email sending is off, so a run is only made and kept here. Each report is a row that opens its sheet (its
// fields, Make it now, its runs, Remove); a last row opens the same sheet to add one.
import { Link, useParams } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { rangeLabel, type AutoReportConfig, type Contact, type NewAutoReport, type ReportPeriod, type ReportRun } from '@vekt/shared';
import { SetterError, useSetterGym } from '../api';
import { DATA_KEYS, addAutoReport, makeReportNow, removeAutoReport, saveAutoReport, useAutoReports, useContacts, useRunHtml } from '../apiData';
import { SheetRow } from '../../design/sheetKit';
import { Btn, CheckBox, Field, Rows, Segmented, caption, glassLink, input } from '../fields';
import { AddButton, HeadAction } from '../frame';
import { Note, SetterShell } from '../SetterShell';
import { Sheet } from '../Sheet';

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

function ReportFields({ value, onChange, contacts, onSubmit }: { value: NewAutoReport; onChange: (v: NewAutoReport) => void; contacts: Contact[]; onSubmit: () => void }) {
  const toggle = (id: string) => onChange({ ...value, contactIds: value.contactIds.includes(id) ? value.contactIds.filter((x) => x !== id) : [...value.contactIds, id] });
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
      <Field label="Name"><input className={input} maxLength={60} value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} /></Field>
      <fieldset className="flex flex-col">
        <legend className={`pb-1.5 ${caption}`}>How often</legend>
        <Segmented label="How often" value={value.period} options={(['month', 'quarter'] as const).map((p) => ({ value: p, label: PERIOD_LABEL[p] }))} onChange={(p) => onChange({ ...value, period: p })} />
      </fieldset>
      <fieldset className="flex flex-col">
        <legend className={`pb-1.5 ${caption}`}>Who gets it</legend>
        <Rows>
          {contacts.map((k) => (
            <label key={k.id} className="flex min-h-[50px] cursor-pointer items-center gap-3 px-4 text-[16px]">
              <span className="min-w-0 flex-1 truncate">
                {`${k.firstName} ${k.lastName}`.trim()} <span className="text-fg-muted">{k.email}</span>
              </span>
              <CheckBox checked={value.contactIds.includes(k.id)} onChange={() => toggle(k.id)} />
            </label>
          ))}
        </Rows>
      </fieldset>
    </form>
  );
}

/** A run's page, as the worker built it. The sandbox runs no scripts and gives the page no access to the app. */
export function RunPage({ html }: { html: string }) {
  return <iframe title="Report" sandbox="" srcDoc={html} className="h-[70vh] w-full rounded-[14px] bg-white" />;
}

function RunRow({ run }: { run: ReportRun }) {
  const [open, setOpen] = useState(false);
  const page = useRunHtml(open ? run.id : null);
  return (
    <li className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[15px]">{rangeLabel(run.from, run.to)} <span className="text-fg-muted">· {run.sent ? 'Emailed' : 'Not emailed'}</span></p>
        <Btn aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show'}</Btn>
      </div>
      {open && (page.data != null ? <RunPage html={page.data} /> : <p className="text-[15px] text-fg-muted">{page.isError ? 'The report didn’t load.' : 'Loading…'}</p>)}
    </li>
  );
}

/** One report's sheet (or a new one's): its fields and Save (Add) in the footer, then Make it now, its runs and Remove. */
export function ReportSheet({ slug, config, contacts, onClose }: { slug: string; config: AutoReportConfig | null; contacts: Contact[]; onClose: () => void }) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<NewAutoReport>(config ?? BLANK);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const run = async (job: () => Promise<unknown>, close: boolean) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await job();
      await qc.invalidateQueries({ queryKey: DATA_KEYS.autoReports(slug) });
      if (close) onClose();
    } catch (e) {
      setError(autoReportError(e));
    } finally {
      setBusy(false);
    }
  };
  const ok = draft.name.trim() !== '';
  const save = () => (ok && !busy ? run(() => (config ? saveAutoReport(config.id, draft) : addAutoReport(slug, draft)), true) : undefined);
  return (
    <Sheet
      label={config ? `Report ${config.name}` : 'Add an automated report'}
      onClose={onClose}
      footer={
        <Btn kind="fill" className="w-full" disabled={busy || !ok} onClick={() => void save()}>
          {config ? 'Save' : 'Add'}
        </Btn>
      }
    >
      <h2>{config ? config.name : 'Add an automated report'}</h2>
      <ReportFields value={draft} onChange={setDraft} contacts={contacts} onSubmit={() => void save()} />
      {error && <p className="text-[15px] text-ink-vermilion-text" role="alert">{error}</p>}
      {config && (
        <section aria-label="Reports made" className="flex flex-col gap-3">
          <h3 className={`px-1 ${caption}`}>Reports made</h3>
          {config.runs.length === 0 ? (
            <p className="text-[15px] text-fg-muted">No reports made yet.</p>
          ) : (
            <ul className="flex flex-col gap-2">{config.runs.map((r) => <RunRow key={r.id} run={r} />)}</ul>
          )}
          <Btn className="self-start" disabled={busy} onClick={() => void run(async () => { const r = await makeReportNow(config.id); setNotice(r.remade ? 'Remade.' : 'Made.'); }, false)}>
            Make it now
          </Btn>
          {notice && <p className="text-[15px] text-fg-muted" role="status">{notice}</p>}
        </section>
      )}
      {config &&
        (confirm ? (
          <div className="flex flex-wrap items-center gap-2" role="alert">
            <p className="w-full text-[15px]">Remove {config.name} and its past reports?</p>
            <Btn kind="danger" disabled={busy} onClick={() => void run(() => removeAutoReport(config.id), true)}>Yes, remove</Btn>
            <Btn onClick={() => setConfirm(false)}>Keep</Btn>
          </div>
        ) : (
          <Btn kind="danger" className="self-start" aria-label={`Remove ${config.name}`} onClick={() => setConfirm(true)}>
            Remove
          </Btn>
        ))}
    </Sheet>
  );
}


/** `contactsLink` is the in-app link the screen passes; the plain anchor is the fallback outside the router. */
export function AutoReportsView({ slug, configs, contacts, contactsLink }: { slug: string; configs: AutoReportConfig[]; contacts: Contact[]; contactsLink?: ReactNode }) {
  // The report whose sheet is open, 'new' for the add sheet.
  const [open, setOpen] = useState<string | null>(null);
  const editing = open && open !== 'new' ? (configs.find((c) => c.id === open) ?? null) : null;
  return (
    <div className="flex flex-col gap-5 px-4 py-5 lg:max-w-xl lg:px-8">
      <p className="rounded-[14px] bg-white/[0.06] p-4 text-[15px]">Email sending is off. Reports are made and kept here, but nobody is emailed yet.</p>
      {configs.length === 0 ? (
        <p className="text-[15px] text-fg-muted">No automated reports yet.</p>
      ) : (
        <Rows>
          {configs.map((c) => (
            <SheetRow key={c.id} title={c.name} sub={`${PERIOD_LABEL[c.period]} · ${countLabel(c.contactIds.length)}`} value={c.runs.length ? `${c.runs.length} made` : undefined} data={`auto-report-${c.id}`} onTap={() => setOpen(c.id)} />
          ))}
        </Rows>
      )}
      {contacts.length === 0 ? (
        <div className="flex flex-col items-start gap-3">
          <p className="text-[15px]">Add contacts first: an automated report goes to the gym’s contacts.</p>
          {contactsLink ?? <a href={`/setter/${slug}/contacts`} className={glassLink}>Go to Contacts</a>}
        </div>
      ) : (
        <HeadAction>
          <AddButton label="Add an automated report" onClick={() => setOpen('new')} />
        </HeadAction>
      )}
      {open && (open === 'new' || editing) && <ReportSheet key={open} slug={slug} config={editing} contacts={contacts} onClose={() => setOpen(null)} />}
    </div>
  );
}

export function AutoReportsScreen() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const gym = useSetterGym(slug);
  const reports = useAutoReports(slug);
  const contacts = useContacts(slug);
  const title = 'Automated reports';
  if (gym.isPending) return <SetterShell column="lg:max-w-xl" title={title}><Note>Loading…</Note></SetterShell>;
  if (!gym.data) return <SetterShell column="lg:max-w-xl" title={title}><Note>You don’t have access to this gym, or it doesn’t exist.</Note></SetterShell>;
  const shell = { slug: gym.data.slug, name: gym.data.name, role: gym.data.role };
  if (gym.data.role !== 'admin') return <SetterShell column="lg:max-w-xl" gym={shell} title={title}><Note>Only admins can see the automated reports.</Note></SetterShell>;
  if (reports.isPending || contacts.isPending) return <SetterShell column="lg:max-w-xl" gym={shell} title={title}><Note>Loading…</Note></SetterShell>;
  if (!reports.data || !contacts.data) return <SetterShell column="lg:max-w-xl" gym={shell} title={title}><Note>The reports didn’t load. Reload and try again.</Note></SetterShell>;
  return (
    <SetterShell column="lg:max-w-xl" gym={shell} title={title}>
      <AutoReportsView slug={slug} configs={reports.data} contacts={contacts.data}
        contactsLink={<Link to={`/setter/${slug}/contacts`} state={{ from: `/setter/${slug}/auto-reports` }} className={glassLink}>Go to Contacts</Link>} />
    </SetterShell>
  );
}
