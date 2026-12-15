// Reports, Feedback tab: what climbers already give on each live climb (VEKT has no comment or star rating yet). The set
// grade against the climbers', their votes, the styles they tagged against the setter's, sends, tries and reactions.
// "Mine" keeps the signed-in setter's climbs. Counts only; no climber names.
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { feedbackLean, type FeedbackClimb, type SetterColor, type SetterTag } from '@vekt/shared';
import { wallLabel } from '../api';
import { csvHref, useFeedback } from '../apiData';
import { RemixIcon } from '../../design/remixIcons';
import { glassLink, Segmented } from '../fields';
import { gradeLabel } from '../grades';
import { Swatch } from '../Swatch';
import { useGymTags } from '../apiTags';
import { tagName } from '../tags';

type Lean = 'harder' | 'easier' | 'all';
const LEANS: { id: Lean; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'harder', label: 'Graded harder' },
  { id: 'easier', label: 'Graded easier' },
];
const cell = 'border-b border-hair px-3 py-2 text-[14px] align-top';

const top = (counts: Record<string, number>, n = 3) =>
  Object.entries(counts)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, n);

/** "Climbers: harder (2 of 3 votes)", "as set", or nothing yet. */
export function leanLine(c: Pick<FeedbackClimb, 'grade' | 'consensus' | 'votes'>): string {
  const lean = feedbackLean(c);
  if (!lean) return 'No grade votes yet';
  const total = c.votes.harder + c.votes.asSet + c.votes.easier;
  const votes = total ? ` (${total} ${total === 1 ? 'vote' : 'votes'})` : '';
  return c.consensus != null ? `Climbers say ${gradeLabel(c.consensus)}: ${lean}${votes}` : `Climbers lean ${lean}${votes}`;
}

function Row({ slug, c, colors, tags }: { slug: string; c: FeedbackClimb; colors: SetterColor[]; tags: SetterTag[] }) {
  const paint = colors.find((k) => k.name === c.colorName) ?? { name: c.colorName ?? 'colour', hex: c.hex, hex2: c.hex2 };
  const styles = top(c.climberStyles);
  const reactions = top(c.reactions, 4);
  const shared = c.setterTags.filter((t) => c.climberStyles[t]);
  const title = `${wallLabel(slug, c.wallName)}, ${c.colorName?.toLowerCase() ?? 'no colour'} ${gradeLabel(c.grade)}`;
  return (
    <tr>
      <th scope="row" className={`${cell} sticky left-0 z-10 min-w-[8.5rem] max-w-[10rem] bg-bg text-left font-semibold break-words`}>
        {/* At 390 px the climb's name wraps onto a second line instead of being cut off. */}
        <span className="flex items-start gap-2">
          <span className="pt-1">
            <Swatch color={paint} small />
          </span>
          {c.setterClimbId ? (
            <Link to={`/setter/${slug}/climb/${c.setterClimbId}`} className="min-w-0">
              {title}
              <RemixIcon name="arrowRightS" className="ml-0.5 inline size-4 align-[-3px] text-[#6F6E76]" />
            </Link>
          ) : (
            <span className="min-w-0">{title}</span>
          )}
        </span>
        {c.mine && <span className="mt-1 block text-[12px] font-normal text-fg-muted">Yours</span>}
      </th>
      <td className={`${cell} min-w-[12rem]`}>{leanLine(c)}</td>
      <td className={`${cell} text-right tabular-nums`}>{c.sends}</td>
      <td className={`${cell} text-right tabular-nums`}>{c.tries}</td>
      <td className={`${cell} min-w-[12rem]`}>
        {styles.length ? styles.map(([s, n]) => `${tagName(tags, s)} ${n}`).join(' · ') : <span className="text-fg-muted">None tagged</span>}
        {c.setterTags.length > 0 && (
          <span className="mt-1 block text-[12px] text-fg-muted">
            Set as {c.setterTags.map((t) => tagName(tags, t)).join(', ')}
            {shared.length ? `; climbers agree on ${shared.map((t) => tagName(tags, t)).join(', ')}` : ''}
          </span>
        )}
      </td>
      <td className={`${cell} whitespace-nowrap`}>{reactions.length ? reactions.map(([k, n]) => `${k.toLowerCase()} ${n}`).join(' · ') : ''}</td>
      <td className={`${cell} whitespace-nowrap`}>{c.setters.join(', ')}</td>
    </tr>
  );
}

export function FeedbackTab({ slug, colors }: { slug: string; colors: SetterColor[] }) {
  const [mine, setMine] = useState(false);
  const [lean, setLean] = useState<Lean>('all');
  const report = useFeedback(slug, mine);
  const gymTags = useGymTags(slug).data ?? [];
  const rows = (report.data?.climbs ?? []).filter((c) => lean === 'all' || feedbackLean(c) === lean);
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <p className="text-[14px] text-fg-muted">What climbers give today: sends, tries, grade votes, the styles they tag and reactions on sends. Counts only.</p>
      <Segmented
        label="Whose climbs"
        value={mine ? 'mine' : 'all'}
        options={[
          { value: 'all', label: 'Everyone’s' },
          { value: 'mine', label: 'Mine' },
        ]}
        onChange={(v) => setMine(v === 'mine')}
      />
      <Segmented label="Climbers’ grade" value={lean} options={LEANS.map((l) => ({ value: l.id, label: l.label }))} onChange={setLean} />
      {report.isPending ? (
        <p className="text-[15px] text-fg-muted">Loading…</p>
      ) : !report.data ? (
        <p className="text-[15px] text-ink-vermilion-text" role="alert">The report didn’t load. Reload and try again.</p>
      ) : rows.length === 0 ? (
        <p className="text-[15px] text-fg-muted">{mine ? 'None of your climbs are up, or none match.' : 'No climbs match.'}</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[14px] text-fg-muted">{rows.length} {rows.length === 1 ? 'climb' : 'climbs'}</p>
            <a className={glassLink} href={csvHref(slug, 'feedback.csv', { mine: mine ? '1' : undefined })} download>
              <RemixIcon name="download" className="size-5" />
              Download CSV
            </a>
          </div>
          <div className="max-w-full overflow-x-auto rounded-[14px] border border-white/[0.08]" tabIndex={0} aria-label="Feedback table">
            <table className="w-full border-separate border-spacing-0">
              <thead>
                <tr>
                  {['Climb', 'Climbers’ grade', 'Sends', 'Tries', 'Styles climbers tagged', 'Reactions', 'Setters'].map((h, i) => (
                    <th key={h} scope="col" className={`whitespace-nowrap border-b border-hair bg-tile px-3 py-3 text-left text-[13px] font-semibold text-fg-muted ${i === 0 ? 'sticky left-0 z-10' : ''} ${i === 2 || i === 3 ? 'text-right' : ''}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <Row key={c.id} slug={slug} c={c} colors={colors} tags={gymTags} />
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
