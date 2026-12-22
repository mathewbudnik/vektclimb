// /setter/$gym/export: files a manager can take away. Setting data between two dates (one row per climb), and each
// report as a CSV. Every report tab also has its own link that keeps the tab's filter. No climber names or ids in any file.
import { useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { useSetterDue, useSetterGym } from '../api';
import { csvHref } from '../apiData';
import { Rows, caption, fillLink, input, rowLight, sectionTitle } from '../fields';
import { rangeOf } from '../reports';
import { RemixIcon } from '../../design/remixIcons';
import { BottomAction } from '../../design/foot';
import { Note, SetterShell } from '../SetterShell';

const link = 'vekt-glass-row flex min-h-[60px] items-center justify-between gap-3 px-4 text-[16px]';
const MAX_DAYS = 366;
const dayCount = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000) + 1;

export const REPORT_FILES: { file: string; label: string; what: string }[] = [
  { file: 'setters.csv', label: 'Setters', what: 'per setter, for the range above' },
  { file: 'spread.csv', label: 'Spread', what: 'live climbs by grade, color, style and wall' },
  { file: 'climbs.csv', label: 'Climbs', what: 'every live climb with sends, tries and climbers’ grade' },
  { file: 'feedback.csv', label: 'Feedback', what: 'every live climb with votes, styles and reactions' },
  { file: 'engagement.csv', label: 'Engagement', what: 'the last 12 months, by month' },
];

function Body({ slug, today }: { slug: string; today: string }) {
  const [range, setRange] = useState(() => rangeOf('8w', today));
  const valid = range.from <= range.to && dayCount(range.from, range.to) <= MAX_DAYS;
  return (
    <div className="flex min-w-0 flex-col gap-8 px-4 py-5 lg:max-w-2xl lg:px-8">
      <section className="flex flex-col gap-3" aria-label="Setting data">
        <h2 className={sectionTitle}>Setting data</h2>
        <p className="text-[15px] text-fg-muted">One row per climb set in the range: wall, color, grade, setters, style, date set, date stripped and status.</p>
        <div className="grid grid-cols-2 gap-3">
          <label className={`flex flex-col gap-1.5 ${caption}`}>
            From
            <input type="date" className={input} value={range.from} max={range.to} onChange={(e) => e.target.value && setRange({ ...range, from: e.target.value })} />
          </label>
          <label className={`flex flex-col gap-1.5 ${caption}`}>
            To
            <input type="date" className={input} value={range.to} min={range.from} onChange={(e) => e.target.value && setRange({ ...range, to: e.target.value })} />
          </label>
        </div>
        {valid ? (
          <BottomAction>
            <a className={`${fillLink} w-full justify-center`} href={csvHref(slug, 'setting.csv', range)} download>
              Download setting data
            </a>
          </BottomAction>
        ) : (
          <p className="text-[15px] text-ink-vermilion-text" role="alert">Pick a range of 1 to {MAX_DAYS} days, with From before To.</p>
        )}
      </section>
      <section className="flex flex-col gap-1" aria-label="Reports">
        <h2 className={`mb-3 ${sectionTitle}`}>Reports</h2>
        <Rows>
          {REPORT_FILES.map((r) => (
            <div key={r.file}>
              <a {...rowLight} className={link} href={csvHref(slug, r.file, r.file === 'setters.csv' && valid ? range : {})} download>
                <span className="flex flex-col py-2">
                  {r.label}
                  <span className="text-[14px] font-normal text-fg-muted">{r.what}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1 text-[13px] text-fg-muted">
                  CSV
                  <RemixIcon name="download" className="size-4" />
                </span>
              </a>
            </div>
          ))}
        </Rows>
        <p className="mt-2 text-[14px] text-fg-muted">Each report tab has its own Download CSV link, which keeps the tab’s filter and sort.</p>
      </section>
    </div>
  );
}

export function ExportScreen() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const gym = useSetterGym(slug);
  const due = useSetterDue(slug);
  const title = 'Export';
  if (gym.isPending || due.isPending) return <SetterShell column="lg:max-w-2xl" title={title}><Note>Loading…</Note></SetterShell>;
  if (!gym.data || !due.data) return <SetterShell column="lg:max-w-2xl" title={title}><Note>You don’t have access to this gym, or it doesn’t exist.</Note></SetterShell>;
  return (
    <SetterShell column="lg:max-w-2xl" gym={{ slug: gym.data.slug, name: gym.data.name, role: gym.data.role }} title={title}>
      <Body slug={slug} today={due.data.today} />
    </SetterShell>
  );
}
