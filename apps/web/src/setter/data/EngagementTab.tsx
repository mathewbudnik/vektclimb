// Reports, Engagement tab: the last 12 months at the gym from VEKT's own tables. Climbers who sent, tried or checked in,
// check-in days, sends and tries per month, sends by grade, and the live climbs nobody has tried. Counts only.
import type { Engagement } from '@vekt/shared';
import { csvHref, useEngagement } from '../apiData';
import { RemixIcon } from '../../design/remixIcons';
import { glassLink, sectionTitle } from '../fields';
import { SpreadChart } from '../SpreadChart';

const monthName = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });
const cell = 'whitespace-nowrap border-b border-hair px-3 py-2 text-right text-[14px] tabular-nums';

const stat = (n: string | number, label: string) => (
  <div>
    <p className="text-[24px] font-[800] tabular-nums">{n}</p>
    <p className="text-[13px] text-fg-muted">{label}</p>
  </div>
);

export const untriedShare = (r: Pick<Engagement, 'liveClimbs' | 'untriedLive'>) => (r.liveClimbs ? Math.round((r.untriedLive / r.liveClimbs) * 100) : 0);

export function EngagementTab({ slug }: { slug: string }) {
  const report = useEngagement(slug);
  if (report.isPending) return <p className="text-[15px] text-fg-muted">Loading…</p>;
  if (!report.data) return <p className="text-[15px] text-ink-vermilion-text" role="alert">The report didn’t load. Reload and try again.</p>;
  const r = report.data;
  const sends = r.months.reduce((n, m) => n + m.sends, 0);
  const tries = r.months.reduce((n, m) => n + m.tries, 0);
  const visits = r.months.reduce((n, m) => n + m.visits, 0);
  const rows = [...r.months].reverse();
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <p className="text-[14px] text-fg-muted">{monthName(r.from)} to {monthName(r.to)}, from what climbers log in VEKT. A climber counts as active in a month if they sent, tried or checked in.</p>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {stat(r.activeClimbers, 'active climbers')}
        {stat(visits, 'check-in days')}
        {stat(sends, 'sends')}
        {stat(tries, 'tries')}
      </div>
      <section className="flex flex-col gap-2" aria-label="Live climbs nobody has tried">
        <h2 className={sectionTitle}>Live climbs nobody has tried</h2>
        <p className="text-[15px]">
          <span className="font-semibold tabular-nums">{r.untriedLive}</span> of {r.liveClimbs} ({untriedShare(r)}%)
        </p>
      </section>
      <section className="flex flex-col gap-3" aria-label="Sends by grade">
        <h2 className={sectionTitle}>Sends by grade</h2>
        <SpreadChart planned={r.sendsByGrade} />
      </section>
      <section className="flex flex-col gap-3" aria-label="By month">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className={sectionTitle}>By month</h2>
          <a className={glassLink} href={csvHref(slug, 'engagement.csv')} download>
            <RemixIcon name="download" className="size-5" />
            Download CSV
          </a>
        </div>
        <div className="max-w-full overflow-x-auto rounded-[14px] border border-white/[0.08]" tabIndex={0} aria-label="Engagement by month">
          <table className="w-full border-separate border-spacing-0">
            <thead>
              <tr>
                {['Month', 'Active climbers', 'Check-in days', 'Sends', 'Tries'].map((h, i) => (
                  <th key={h} scope="col" className={`whitespace-nowrap border-b border-hair bg-tile px-3 py-3 text-[13px] font-semibold text-fg-muted ${i === 0 ? 'sticky left-0 z-10 text-left' : 'text-right'}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.month}>
                  <th scope="row" className="sticky left-0 z-10 whitespace-nowrap border-b border-hair bg-bg px-3 py-2 text-left text-[14px] font-semibold">{monthName(m.month)}</th>
                  <td className={cell}>{m.activeClimbers}</td>
                  <td className={cell}>{m.visits}</td>
                  <td className={cell}>{m.sends}</td>
                  <td className={cell}>{m.tries}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
