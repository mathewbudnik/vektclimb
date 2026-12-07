// /setter/$gym/reports?tab=setters|spread|climbs: what each setter set, how the gym's live climbs spread against its
// target, and how climbers sent, tried and graded each live climb. Counts only; no climber names.
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import type { SetterColor, SetterReportSetters, SetterReportSpread } from '@vekt/shared';
import { useClimbsReport, useSetterDue, useSetterGym, useSettersReport, useSpreadReport, wallLabel } from './api';
import { gradeLabel } from './grades';
import { input } from './fields';
import { Note, SetterShell } from './SetterShell';
import { GapLines, SpreadChart } from './SpreadChart';
import { Swatch } from './Swatch';
import { tagLabel } from './tags';
import { expectedOf } from './targets';
import { filterClimbs, paintOf, rangeOf, sortClimbs, stiffnessLabel, topStyles, type QuickFilter, type RangePreset, type ReportClimb, type SortKey } from './reports';

type Tab = 'setters' | 'spread' | 'climbs';
const TABS: { tab: Tab; label: string }[] = [
  { tab: 'setters', label: 'Setters' },
  { tab: 'spread', label: 'Spread' },
  { tab: 'climbs', label: 'Climbs' },
];
const PRESETS: { id: RangePreset; label: string }[] = [
  { id: '8w', label: '8 weeks' },
  { id: '3m', label: '3 months' },
  { id: 'year', label: 'This year' },
];
const MAX_DAYS = 366;

const pill = 'min-h-11 rounded-full border border-hair-strong px-4 text-[15px] font-semibold aria-pressed:border-fg aria-pressed:bg-fg aria-pressed:text-bg';
const dayCount = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000) + 1;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const shortDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });


const stat = (n: number, label: string) => (
  <div>
    <p className="text-[20px] font-semibold tabular-nums">{n}</p>
    <p className="text-[13px] text-fg-muted">{label}</p>
  </div>
);

function RangePicker({ today, from, to, onChange }: { today: string; from: string; to: string; onChange: (r: { from: string; to: string }) => void }) {
  const [custom, setCustom] = useState(false);
  const matched = PRESETS.find((p) => {
    const r = rangeOf(p.id, today);
    return r.from === from && r.to === to;
  })?.id;
  const active = custom ? undefined : matched;
  const valid = from <= to && dayCount(from, to) <= MAX_DAYS;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Range">
        {PRESETS.map((p) => (
          <button key={p.id} type="button" className={pill} aria-pressed={active === p.id} onClick={() => { setCustom(false); onChange({ ...rangeOf(p.id, today) }); }}>
            {p.label}
          </button>
        ))}
        <button type="button" className={pill} aria-pressed={!active} onClick={() => setCustom(true)}>
          Custom
        </button>
      </div>
      {!active && (
        <div className="grid grid-cols-2 gap-3 sm:max-w-md">
          <label className="flex flex-col gap-1 text-[15px] font-semibold">
            From
            <input type="date" className={input} value={from} max={to} onChange={(e) => e.target.value && onChange({ from: e.target.value, to })} />
          </label>
          <label className="flex flex-col gap-1 text-[15px] font-semibold">
            To
            <input type="date" className={input} value={to} min={from} onChange={(e) => e.target.value && onChange({ from, to: e.target.value })} />
          </label>
        </div>
      )}
      {!valid && <p className="text-[15px] text-ink-vermilion-text" role="alert">Pick a range of 1 to {MAX_DAYS} days, with From before To.</p>}
    </div>
  );
}

function SetterCard({ s }: { s: SetterReportSetters['setters'][number] }) {
  const styles = topStyles(s.styles);
  return (
    <li className="flex flex-col gap-3 rounded-lg border border-hair p-4" aria-label={s.name}>
      <h3 className="text-[17px] font-semibold">{s.name}</h3>
      <div className="grid grid-cols-3 gap-3">
        {stat(s.climbs, s.climbs === 1 ? 'climb' : 'climbs')}
        {stat(s.sets, s.sets === 1 ? 'set' : 'sets')}
        {stat(s.gems, s.gems === 1 ? 'gem' : 'gems')}
      </div>
      <SpreadChart planned={s.grades} compact />
      <p className="text-[14px] text-fg-muted">{styles.length ? styles.map(([tag, n]) => `${tagLabel(tag)} ${n}`).join(' · ') : 'No styles tagged'}</p>
    </li>
  );
}

function SettersTab({ slug, range, setRange }: { slug: string; range: { from: string; to: string } | null; setRange: (r: { from: string; to: string }) => void }) {
  const due = useSetterDue(slug);
  const today = due.data?.today;
  const shown = range ?? (today ? rangeOf('8w', today) : null);
  const valid = !!shown && shown.from <= shown.to && dayCount(shown.from, shown.to) <= MAX_DAYS;
  const report = useSettersReport(slug, shown?.from ?? '', shown?.to ?? '', valid);
  if (!today || !shown) return <Note>Loading…</Note>;
  const notRun = report.data ? !report.data.runByVekt : false;
  return (
    <div className="flex flex-col gap-5">
      <RangePicker today={today} from={shown.from} to={shown.to} onChange={setRange} />
      {valid && report.isPending && <p className="text-[15px] text-fg-muted">Loading…</p>}
      {valid && report.isError && <p className="text-[15px] text-ink-vermilion-text" role="alert">The report didn’t load. Reload and try again.</p>}
      {report.data && report.data.setters.length === 0 && (
        <p className="text-[15px] text-fg-muted">{notRun ? 'Setter names start once this gym is run in VEKT.' : `Nothing was set from ${shortDay(report.data.from)} to ${shortDay(report.data.to)}.`}</p>
      )}
      {report.data && report.data.setters.length > 0 && (
        <>
          <p className="text-[14px] text-fg-muted">
            {plural(report.data.total, 'climb')} set from {shortDay(report.data.from)} to {shortDay(report.data.to)}. A climb set by two setters counts for each of them.
          </p>
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {report.data.setters.map((s) => (
              <SetterCard key={s.staffId} s={s} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-3">
      <h2 className="text-[17px] font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function SpreadTab({ slug, colors: gymColors }: { slug: string; colors: SetterColor[] }) {
  const report = useSpreadReport(slug);
  if (report.isPending) return <Note>Loading…</Note>;
  if (!report.data) return <p className="text-[15px] text-ink-vermilion-text" role="alert">The report didn’t load. Reload and try again.</p>;
  const r: SetterReportSpread = report.data;
  if (r.total === 0) return <p className="text-[15px] text-fg-muted">No climbs are up yet.</p>;
  const colors = r.colors.filter((c) => c.count > 0);
  const styles = Object.entries(r.styles).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return (
    <div className="flex flex-col gap-8">
      <Section title="By grade">
        <p className="text-[14px] text-fg-muted">{plural(r.total, 'climb')} up{r.targets ? ', against the gym’s target' : '. No target set, so no ticks.'}</p>
        <SpreadChart planned={r.grades} expected={expectedOf(r.targets, r.grades)} />
        <GapLines targets={r.targets} planned={r.grades} />
      </Section>
      <Section title="By colour">
        <ul className="grid grid-cols-2 gap-x-6 sm:grid-cols-3 lg:grid-cols-4">
          {colors.map((c) => (
            <li key={c.colorId ?? 'none'} className="flex min-h-11 items-center gap-2 border-b border-hair text-[15px]">
              <Swatch color={paintOf(gymColors, c)} />
              <span className="min-w-0 flex-1 truncate">{c.name}</span>
              <span className="font-semibold tabular-nums">{c.count}</span>
            </li>
          ))}
        </ul>
      </Section>
      <Section title="By style">
        {styles.length === 0 ? (
          <p className="text-[15px] text-fg-muted">No styles tagged yet.</p>
        ) : (
          <ol className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
            {styles.map(([tag, n], i) => (
              <li key={tag} className="flex min-h-11 items-center gap-3 border-b border-hair text-[15px]">
                <span className="w-5 text-[13px] tabular-nums text-fg-muted">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate">{tagLabel(tag)}</span>
                <span className="font-semibold tabular-nums">{n}</span>
              </li>
            ))}
          </ol>
        )}
      </Section>
      <Section title="By wall">
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {r.walls.map((w) => (
            <li key={w.id} className="flex flex-col gap-2 rounded-lg border border-hair p-4" aria-label={wallLabel(slug, w.name)}>
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="truncate text-[15px] font-semibold">{wallLabel(slug, w.name)}</h3>
                <span className="text-[13px] text-fg-muted">{plural(w.total, 'climb')}</span>
              </div>
              <SpreadChart planned={w.grades} compact />
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}

const FILTERS: { id: QuickFilter; label: string }[] = [
  { id: 'untried', label: 'Nobody’s tried' },
  { id: 'harder', label: 'Harder than set' },
  { id: 'easier', label: 'Easier than set' },
];
const COLUMNS: { key: SortKey | null; label: string; num?: boolean }[] = [
  { key: null, label: 'Wall' },
  { key: 'grade', label: 'Grade' },
  { key: null, label: 'Climbers’ grade' },
  { key: 'stiffness', label: 'Stiffness' },
  { key: 'sends', label: 'Sends', num: true },
  { key: 'tries', label: 'Tries', num: true },
  { key: 'age', label: 'Days up', num: true },
  { key: null, label: 'Setters' },
];
const cell = 'whitespace-nowrap border-b border-hair px-3 py-2 text-[14px]';
const sticky = 'sticky left-0 z-10 bg-bg';
const stickyHead = 'sticky left-0 z-10';

function ClimbRow({ slug, c, colors }: { slug: string; c: ReportClimb; colors: SetterColor[] }) {
  return (
    <tr>
      <th scope="row" className={`${cell} ${sticky} max-w-[9rem] truncate text-left font-semibold`}>
        <Link to={`/setter/${slug}/climb/${c.id}`} className="underline-offset-2 hover:underline">{wallLabel(slug, c.wallName)}</Link>
      </th>
      <td className={cell}>
        <span className="flex items-center gap-2">
          <Swatch color={paintOf(colors, { name: c.colorName, hex: c.hex })} />
          <span>{c.colorName ?? 'No colour'}</span>
          <span className="font-semibold">{gradeLabel(c.grade)}</span>
        </span>
      </td>
      <td className={cell}>{c.consensus == null ? '' : gradeLabel(c.consensus)}</td>
      <td className={cell}>{stiffnessLabel(c.stiffness)}</td>
      <td className={`${cell} text-right tabular-nums`}>{c.sends}</td>
      <td className={`${cell} text-right tabular-nums`}>{c.tries}</td>
      <td className={`${cell} text-right tabular-nums`}>{c.ageDays}</td>
      <td className={cell}>{c.setters.join(', ')}</td>
    </tr>
  );
}

function ClimbsTab({ slug, colors }: { slug: string; colors: SetterColor[] }) {
  const report = useClimbsReport(slug);
  const [filter, setFilter] = useState<QuickFilter | null>(null);
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({ key: 'sends', dir: 'asc' });
  if (report.isPending) return <Note>Loading…</Note>;
  if (!report.data) return <p className="text-[15px] text-ink-vermilion-text" role="alert">The report didn’t load. Reload and try again.</p>;
  if (report.data.climbs.length === 0) return <p className="text-[15px] text-fg-muted">No climbs are up yet.</p>;
  const rows = sortClimbs(filterClimbs(report.data.climbs, filter), sort.key, sort.dir);
  const pick = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'grade' || key === 'stiffness' || key === 'age' ? 'desc' : 'asc' }));
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Quick filters">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" className={pill} aria-pressed={filter === f.id} onClick={() => setFilter(filter === f.id ? null : f.id)}>
            {f.label}
          </button>
        ))}
      </div>
      <p className="text-[14px] text-fg-muted">{plural(rows.length, 'climb')}{filter ? ` of ${report.data.climbs.length}` : ''}. Sorted by {COLUMNS.find((c) => c.key === sort.key)?.label.toLowerCase()}, {sort.dir === 'asc' ? 'lowest' : 'highest'} first.</p>
      {rows.length === 0 ? (
        <p className="text-[15px] text-fg-muted">No climbs match.</p>
      ) : (
        <div className="max-w-full overflow-x-auto rounded-lg border border-hair" tabIndex={0} aria-label="Climbs table">
          <table className="w-full border-separate border-spacing-0">
            <thead>
              <tr>
                {COLUMNS.map((col, i) => (
                  <th key={col.label} scope="col" aria-sort={col.key && col.key === sort.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined} className={`whitespace-nowrap border-b border-hair ${i === 0 ? stickyHead : ''} bg-tile text-left text-[13px] font-semibold text-fg-muted`}>
                    {col.key ? (
                      <button type="button" className={`flex min-h-11 w-full items-center gap-1 px-3 ${col.num ? 'justify-end' : ''}`} onClick={() => pick(col.key as SortKey)}>
                        {col.label}
                        <span aria-hidden="true">{col.key === sort.key ? (sort.dir === 'asc' ? '↑' : '↓') : ''}</span>
                      </button>
                    ) : (
                      <span className="flex min-h-11 items-center px-3">{col.label}</span>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <ClimbRow key={c.id} slug={slug} c={c} colors={colors} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function ReportsScreen() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const search = useSearch({ strict: false }) as { tab?: Tab; from?: string; to?: string };
  const { tab = 'setters' } = search;
  const range = search.from && search.to ? { from: search.from, to: search.to } : null;
  const navigate = useNavigate();
  const setRange = (r: { from: string; to: string }) => void navigate({ to: '/setter/$gym/reports', params: { gym: slug }, search: { ...search, ...r }, replace: true });
  const gym = useSetterGym(slug);
  const title = 'Reports';
  if (gym.isPending) return <SetterShell title={title}><Note>Loading…</Note></SetterShell>;
  if (!gym.data) return <SetterShell title={title}><Note>You don’t have access to this gym, or it doesn’t exist.</Note></SetterShell>;
  const shell = { slug: gym.data.slug, name: gym.data.name, role: gym.data.role };
  return (
    <SetterShell gym={shell} title={title}>
      <div className="flex min-w-0 flex-col gap-5 px-4 py-5 lg:max-w-[1100px] lg:px-8">
        <nav className="flex gap-2" aria-label="Reports">
          {TABS.map((t) => (
            <Link
              key={t.tab}
              to="/setter/$gym/reports"
              params={{ gym: slug }}
              search={{ ...search, tab: t.tab }}
              replace
              activeOptions={{ exact: true, includeSearch: true }}
              aria-current={tab === t.tab ? 'page' : undefined}
              className="flex min-h-11 items-center rounded-full border border-hair-strong px-4 text-[15px] font-semibold aria-[current=page]:border-fg aria-[current=page]:bg-fg aria-[current=page]:text-bg"
            >
              {t.label}
            </Link>
          ))}
        </nav>
        {tab === 'setters' && <SettersTab slug={slug} range={range} setRange={setRange} />}
        {tab === 'spread' && <SpreadTab slug={slug} colors={gym.data.colors} />}
        {tab === 'climbs' && <ClimbsTab slug={slug} colors={gym.data.colors} />}
      </div>
    </SetterShell>
  );
}
