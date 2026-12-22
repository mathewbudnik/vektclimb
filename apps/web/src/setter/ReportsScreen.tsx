// /setter/$gym/reports?tab=setters|spread|climbs|engagement|feedback: what each setter set, how the gym's live climbs
// spread against its target, how climbers sent, tried and graded each live climb, the gym's last 12 months, and climbers'
// feedback per climb. Counts only; no climber names. Each tab is one entry in TABS; the history import adds its own there.
// On a phone (owner, 2026-12-16: "mobile really needs to be very simple") only Spread, Climbs and Feedback show, Spread
// is the chart alone (PhoneSpread), and the CSV downloads and the Climbs tab's roll-ups are desktop only.
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { usePhone } from './usePhone';
import { rollUp, type SetterColor, type SetterReportSettersPlus, type SetterReportSpread, type SetterTag } from '@vekt/shared';
import { useGymTags } from './apiTags';
import { useSetterDue, useSetterGym, useSpreadReport, wallLabel } from './api';
import { csvHref, useClimbsReportPlus, useSettersReportPlus } from './apiData';
import { EngagementTab } from './data/EngagementTab';
import { FeedbackTab } from './data/FeedbackTab';
import { dayLabel } from './calendar';
import { gradeLabel } from './grades';
import { RemixIcon } from '../design/remixIcons';
import { caption, ChevronName, chip, glassLink, input, Segmented, sectionTitle } from './fields';
import { Note, SetterShell } from './SetterShell';
import { GapLines, SpreadChart } from './SpreadChart';
import { Swatch } from './Swatch';
import { tagName } from './tags';
import { expectedOf } from './targets';
import { colourStacks, filterClimbs, gradeCounts, paintOf, rangeOf, sortClimbs, stiffnessLabel, topStyles, type QuickFilter, type RangePreset, type SortKey } from './reports';
import type { ReportClimbRow } from '@vekt/shared';

type TabProps = { slug: string; colors: SetterColor[]; range: { from: string; to: string } | null; setRange: (r: { from: string; to: string }) => void };
/** The report tabs in order. A tab is one entry: its `tab` id (the `?tab=` value), its label and what it renders. */
const TABS: { tab: string; label: string; render: (p: TabProps) => ReactNode }[] = [
  { tab: 'setters', label: 'Setters', render: (p) => <SettersTab slug={p.slug} range={p.range} setRange={p.setRange} /> },
  { tab: 'spread', label: 'Spread', render: (p) => <SpreadTab slug={p.slug} colors={p.colors} /> },
  { tab: 'climbs', label: 'Climbs', render: (p) => <ClimbsTab slug={p.slug} colors={p.colors} /> },
  { tab: 'engagement', label: 'Engagement', render: (p) => <EngagementTab slug={p.slug} /> },
  { tab: 'feedback', label: 'Feedback', render: (p) => <FeedbackTab slug={p.slug} colors={p.colors} /> },
];
/** The tabs a phone shows. */
const PHONE_TABS = ['spread', 'climbs', 'feedback'];
const PRESETS: { id: RangePreset; label: string }[] = [
  { id: '8w', label: '8 weeks' },
  { id: '3m', label: '3 months' },
  { id: 'year', label: 'This year' },
];
const MAX_DAYS = 366;

/** Download CSV: a glass link with the download glyph. */
const csvLink = `${glassLink} self-start`;
const dayCount = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000) + 1;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;


const stat = (n: number, label: string) => (
  <div>
    <p className="text-[24px] font-[800] tabular-nums">{n}</p>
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
      <Segmented
        label="Range"
        value={active ?? 'custom'}
        options={[...PRESETS.map((p) => ({ value: p.id as RangePreset | 'custom', label: p.label })), { value: 'custom', label: 'Custom' }]}
        onChange={(id) => {
          if (id === 'custom') return setCustom(true);
          setCustom(false);
          onChange({ ...rangeOf(id, today) });
        }}
      />
      {!active && (
        <div className="grid grid-cols-2 gap-3 sm:max-w-md">
          <label className={`flex flex-col gap-1.5 ${caption}`}>
            From
            <input type="date" className={input} value={from} max={to} onChange={(e) => e.target.value && onChange({ from: e.target.value, to })} />
          </label>
          <label className={`flex flex-col gap-1.5 ${caption}`}>
            To
            <input type="date" className={input} value={to} min={from} onChange={(e) => e.target.value && onChange({ from, to: e.target.value })} />
          </label>
        </div>
      )}
      {!valid && <p className="text-[15px] text-ink-vermilion-text" role="alert">Pick a range of 1 to {MAX_DAYS} days, with From before To.</p>}
    </div>
  );
}

function SetterCard({ s, tags }: { s: SetterReportSettersPlus['setters'][number]; tags: SetterTag[] }) {
  const styles = topStyles(s.styles);
  return (
    <li className="flex flex-col gap-3 rounded-[14px] bg-white/[0.06] p-4" aria-label={s.name}>
      <h3 className="text-[17px] font-semibold">{s.name}</h3>
      <div className="grid grid-cols-3 gap-3">
        {stat(s.climbs, s.climbs === 1 ? 'climb' : 'climbs')}
        {stat(s.sets, s.sets === 1 ? 'set' : 'sets')}
        {stat(s.gems, s.gems === 1 ? 'gem' : 'gems')}
        {stat(s.walls, s.walls === 1 ? 'wall' : 'walls')}
        <div>
          <p className="text-[24px] font-[800] tabular-nums">{s.perSet}</p>
          <p className="text-[13px] text-fg-muted">climbs per set</p>
        </div>
        <div className="min-w-0">
          {s.topColor ? (
            <p className="flex items-center gap-1.5 text-[17px] font-semibold">
              <Swatch color={{ name: s.topColor.name, hex: s.topColor.hex, hex2: null }} small />
              <span className="truncate">{s.topColor.name.toLowerCase()}</span>
            </p>
          ) : (
            <p className="text-[17px] text-fg-muted">none</p>
          )}
          <p className="text-[13px] text-fg-muted">most-set color</p>
        </div>
      </div>
      <SpreadChart planned={s.grades} compact />
      <p className="text-[14px] text-fg-muted">{styles.length ? styles.map(([tag, n]) => `${tagName(tags, tag)} ${n}`).join(' · ') : 'No styles tagged'}</p>
    </li>
  );
}

function SettersTab({ slug, range, setRange }: { slug: string; range: { from: string; to: string } | null; setRange: (r: { from: string; to: string }) => void }) {
  const due = useSetterDue(slug);
  const gymTags = useGymTags(slug).data ?? [];
  const today = due.data?.today;
  const shown = range ?? (today ? rangeOf('8w', today) : null);
  const valid = !!shown && shown.from <= shown.to && dayCount(shown.from, shown.to) <= MAX_DAYS;
  const report = useSettersReportPlus(slug, shown?.from ?? '', shown?.to ?? '', valid);
  if (!today || !shown) return <Note>Loading…</Note>;
  const notRun = report.data ? !report.data.runByVekt : false;
  return (
    <div className="flex flex-col gap-5">
      <RangePicker today={today} from={shown.from} to={shown.to} onChange={setRange} />
      {valid && report.isPending && <p className="text-[15px] text-fg-muted">Loading…</p>}
      {valid && report.isError && <p className="text-[15px] text-ink-vermilion-text" role="alert">The report didn’t load. Reload and try again.</p>}
      {report.data && report.data.setters.length === 0 && (
        <p className="text-[15px] text-fg-muted">{notRun ? 'Setter names start once this gym is run in VEKT.' : `Nothing was set from ${dayLabel(report.data.from, 'long')} to ${dayLabel(report.data.to, 'long')}.`}</p>
      )}
      {report.data && report.data.setters.length > 0 && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[14px] text-fg-muted">
              {plural(report.data.total, 'climb')} set in VEKT from {dayLabel(report.data.from, 'long')} to {dayLabel(report.data.to, 'long')}. A climb set by two setters counts for each of them.
            </p>
            <a className={csvLink} href={csvHref(slug, 'setters.csv', { from: report.data.from, to: report.data.to })} download>
              <RemixIcon name="download" className="size-5" />
              Download CSV
            </a>
          </div>
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {report.data.setters.map((s) => (
              <SetterCard key={s.staffId} s={s} tags={gymTags} />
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
      <h2 className={sectionTitle}>{title}</h2>
      {children}
    </section>
  );
}

/**
 * Spread on a phone (owner, 2026-12-16): the bars with the red target marks, each count with how far it is off its mark
 * ("13 +4"), a style filter, and a tap on a grade for its climbs by colour. The lists under the chart are desktop only.
 * A picked style has no marks: the targets are for the whole gym.
 */
function PhoneSpread({ slug, r, colors, tags }: { slug: string; r: SetterReportSpread; colors: SetterColor[]; tags: SetterTag[] }) {
  const live = useClimbsReportPlus(slug);
  const [style, setStyle] = useState('');
  const rows = live.data?.climbs ?? null;
  // An older worker sends no tags: then there is nothing to filter by.
  const styles = rows?.some((c) => c.tags) ? Object.entries(r.styles).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])) : [];
  const shown = style && rows ? rows.filter((c) => c.tags?.includes(style)) : null;
  const grades = shown ? gradeCounts(shown) : r.grades;
  return (
    <Section title="By grade">
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 text-[14px] text-fg-muted">
          {shown ? `${plural(shown.length, 'climb')} tagged ${tagName(tags, style)}` : `${plural(r.total, 'climb')} up`}
          {!shown && (r.targets ? '. Red marks: the gym’s target.' : '. No target set.')}
        </p>
        {styles.length > 0 && (
          <label className="shrink-0">
            <span className="sr-only">Style</span>
            <select className="min-h-11 max-w-[11rem] rounded-full bg-white/[0.08] px-3 text-[16px] font-semibold" value={style} onChange={(e) => setStyle(e.target.value)}>
              <option value="">All styles</option>
              {styles.map(([key]) => (
                <option key={key} value={key}>{tagName(tags, key)}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      <SpreadChart planned={grades} expected={shown ? null : expectedOf(r.targets, r.grades)} diff segments={rows ? colourStacks(shown ?? rows, colors) : null} />
    </Section>
  );
}

function SpreadTab({ slug, colors: gymColors }: { slug: string; colors: SetterColor[] }) {
  const report = useSpreadReport(slug);
  const gymTags = useGymTags(slug).data ?? [];
  const phone = usePhone();
  if (report.isPending) return <Note>Loading…</Note>;
  if (!report.data) return <p className="text-[15px] text-ink-vermilion-text" role="alert">The report didn’t load. Reload and try again.</p>;
  const r: SetterReportSpread = report.data;
  if (r.total === 0) return <p className="text-[15px] text-fg-muted">No climbs are up yet.</p>;
  if (phone) return <PhoneSpread slug={slug} r={r} colors={gymColors} tags={gymTags} />;
  const colors = r.colors.filter((c) => c.count > 0);
  const styles = Object.entries(r.styles).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return (
    <div className="flex flex-col gap-8">
      <a className={`${glassLink} -mb-4 self-end`} href={csvHref(slug, 'spread.csv')} download>
        <RemixIcon name="download" className="size-5" />
        Download CSV
      </a>
      <Section title="By grade">
        <p className="text-[14px] text-fg-muted">{plural(r.total, 'climb')} up{r.targets ? ', against the gym’s target' : '. No target set, so no ticks.'}</p>
        <SpreadChart planned={r.grades} expected={expectedOf(r.targets, r.grades)} />
        <GapLines targets={r.targets} planned={r.grades} />
      </Section>
      <Section title="By color">
        <ul className="grid grid-cols-2 gap-x-6 sm:grid-cols-3 lg:grid-cols-4">
          {colors.map((c) => (
            <li key={c.colorId ?? 'none'} className="flex min-h-11 items-center gap-2 border-b border-hair text-[15px]">
              <Swatch color={paintOf(gymColors, c)} />
              <span className="min-w-0 flex-1 truncate">{c.name.toLowerCase()}</span>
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
                <span className="min-w-0 flex-1 truncate">{tagName(gymTags, tag)}</span>
                <span className="font-semibold tabular-nums">{n}</span>
              </li>
            ))}
          </ol>
        )}
      </Section>
      <Section title="By wall">
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {r.walls.map((w) => (
            <li key={w.id} className="flex flex-col gap-2 rounded-[14px] bg-white/[0.06] p-4" aria-label={wallLabel(slug, w.name)}>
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
const stickyHead = 'sticky left-0 z-10';
/** The first column at 390 px: it stays put while the rest scrolls, and a long name wraps instead of being cut off. */
const firstCol = 'sticky left-0 z-10 min-w-[9.5rem] max-w-[10rem] border-b border-hair bg-bg px-3 py-2 text-left text-[14px] font-semibold break-words';

function ClimbRow({ slug, c, colors }: { slug: string; c: ReportClimbRow; colors: SetterColor[] }) {
  return (
    <tr>
      <th scope="row" className={firstCol}>
        {/* The editor opens a setter climb; a climb that came from Plastic has none, so it has no link. */}
        {c.setterClimbId ? (
          <Link to={`/setter/${slug}/climb/${c.setterClimbId}`}>
            <ChevronName text={wallLabel(slug, c.wallName)} />
          </Link>
        ) : (
          wallLabel(slug, c.wallName)
        )}
      </th>
      <td className={cell}>
        <span className="flex items-center gap-2">
          <Swatch color={paintOf(colors, { colorId: c.colorId, name: c.colorName, hex: c.hex, hex2: c.hex2 })} />
          <span>{c.colorName?.toLowerCase() ?? 'no color'}</span>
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

function RollUpTable({ slug, rows, by }: { slug: string; rows: ReportClimbRow[]; by: 'wall' | 'setter' }) {
  const lines = rollUp(rows, by);
  return (
    <div className="max-w-full overflow-x-auto rounded-[14px] border border-white/[0.08]" tabIndex={0} aria-label={by === 'wall' ? 'By wall' : 'By setter'}>
      <table className="w-full border-separate border-spacing-0">
        <thead>
          <tr>
            {[by === 'wall' ? 'Wall' : 'Setter', 'Climbs', 'Sends', 'Tries', 'Untried'].map((h, i) => (
              <th key={h} scope="col" className={`whitespace-nowrap border-b border-hair bg-tile px-3 py-3 text-[13px] font-semibold text-fg-muted ${i === 0 ? `${stickyHead} text-left` : 'text-right'}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.key}>
              <th scope="row" className={firstCol}>{by === 'wall' ? wallLabel(slug, l.key) : l.key}</th>
              <td className={`${cell} text-right tabular-nums`}>{l.climbs}</td>
              <td className={`${cell} text-right tabular-nums`}>{l.sends}</td>
              <td className={`${cell} text-right tabular-nums`}>{l.tries}</td>
              <td className={`${cell} text-right tabular-nums`}>{l.untried}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type ClimbsView = 'climbs' | 'wall' | 'setter';
const VIEWS: { id: ClimbsView; label: string }[] = [
  { id: 'climbs', label: 'Each climb' },
  { id: 'wall', label: 'By wall' },
  { id: 'setter', label: 'By setter' },
];

function ClimbsTab({ slug, colors }: { slug: string; colors: SetterColor[] }) {
  const report = useClimbsReportPlus(slug);
  const [view, setView] = useState<ClimbsView>('climbs');
  const [filter, setFilter] = useState<QuickFilter | null>(null);
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({ key: 'sends', dir: 'asc' });
  if (report.isPending) return <Note>Loading…</Note>;
  if (!report.data) return <p className="text-[15px] text-ink-vermilion-text" role="alert">The report didn’t load. Reload and try again.</p>;
  if (report.data.climbs.length === 0) return <p className="text-[15px] text-fg-muted">No climbs are up yet.</p>;
  const rows = sortClimbs(filterClimbs(report.data.climbs, filter), sort.key, sort.dir);
  const pick = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'grade' || key === 'stiffness' || key === 'age' ? 'desc' : 'asc' }));
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="max-lg:hidden">
        <Segmented label="Show" value={view} options={VIEWS.map((v) => ({ value: v.id, label: v.label }))} onChange={setView} />
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:px-0" role="group" aria-label="Quick filters">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" className={`${chip} shrink-0`} aria-pressed={filter === f.id} onClick={() => setFilter(filter === f.id ? null : f.id)}>
            {f.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[14px] text-fg-muted">
          {plural(rows.length, 'climb')}{filter ? ` of ${report.data.climbs.length}` : ''}.{view === 'climbs' ? ` Sorted by ${COLUMNS.find((c) => c.key === sort.key)?.label.toLowerCase()}, ${sort.dir === 'asc' ? 'lowest' : 'highest'} first.` : ''}
        </p>
        <a className={`${glassLink} max-lg:hidden`} href={csvHref(slug, 'climbs.csv', { filter: filter ?? undefined, sort: sort.key, dir: sort.dir })} download>
          <RemixIcon name="download" className="size-5" />
          Download CSV
        </a>
      </div>
      {rows.length > 0 && view !== 'climbs' ? (
        <RollUpTable slug={slug} rows={rows} by={view} />
      ) : rows.length === 0 ? (
        <p className="text-[15px] text-fg-muted">No climbs match.</p>
      ) : (
        <div className="max-w-full overflow-x-auto rounded-[14px] border border-white/[0.08]" tabIndex={0} aria-label="Climbs table">
          <table className="w-full border-separate border-spacing-0">
            <thead>
              <tr>
                {COLUMNS.map((col, i) => (
                  <th key={col.label} scope="col" aria-sort={col.key && col.key === sort.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined} className={`whitespace-nowrap border-b border-hair ${i === 0 ? stickyHead : ''} bg-tile text-left text-[13px] font-semibold text-fg-muted`}>
                    {col.key ? (
                      <button type="button" className={`flex min-h-11 w-full items-center gap-1 px-3 ${col.num ? 'justify-end' : ''}`} onClick={() => pick(col.key as SortKey)}>
                        {col.label}
                        {col.key === sort.key && <RemixIcon name={sort.dir === 'asc' ? 'arrowUp' : 'arrowDown'} className="size-3.5" />}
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
  const search = useSearch({ strict: false }) as { tab?: string; from?: string; to?: string };
  const phone = usePhone();
  const tabs = phone ? TABS.filter((t) => PHONE_TABS.includes(t.tab)) : TABS;
  const tab = tabs.some((t) => t.tab === search.tab) ? search.tab! : phone ? 'spread' : 'setters';
  const range = search.from && search.to ? { from: search.from, to: search.to } : null;
  const navigate = useNavigate();
  const setRange = (r: { from: string; to: string }) => void navigate({ to: '/setter/$gym/reports', params: { gym: slug }, search: { ...search, ...r }, replace: true });
  const gym = useSetterGym(slug);
  const title = 'Reports';
  if (gym.isPending) return <SetterShell title={title}><Note>Loading…</Note></SetterShell>;
  if (!gym.data) return <SetterShell title={title}><Note>You don’t have access to this gym, or it doesn’t exist.</Note></SetterShell>;
  const shell = { slug: gym.data.slug, name: gym.data.name, role: gym.data.role };
  return (
    <SetterShell gym={shell} title={title} back={{ to: `/setter/${slug}`, search: { view: 'list' }, label: 'Back to the gym' }}>
      <div className="flex min-w-0 flex-col gap-5 px-4 py-5 lg:max-w-[1100px] lg:px-8">
        <nav className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:px-0" aria-label="Reports">
          {tabs.map((t) => (
            <Link
              key={t.tab}
              to="/setter/$gym/reports"
              params={{ gym: slug }}
              search={{ ...search, tab: t.tab }}
              replace
              activeOptions={{ exact: true, includeSearch: true }}
              aria-current={tab === t.tab ? 'page' : undefined}
              className="vekt-glass inline-flex min-h-11 shrink-0 items-center rounded-full px-4 text-[15px] font-semibold active:!bg-[var(--gk-fill-press)] aria-[current=page]:!bg-[var(--select)] aria-[current=page]:!text-[var(--on-select)] aria-[current=page]:before:!hidden"
            >
              {t.label}
            </Link>
          ))}
        </nav>
        {TABS.find((t) => t.tab === tab)!.render({ slug, colors: gym.data.colors, range, setRange })}
      </div>
    </SetterShell>
  );
}
