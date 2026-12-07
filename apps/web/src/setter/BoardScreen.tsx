// /setter/$gym/day/$date: the setting day's board, the crew's whiteboard on a phone. Each wall being set, its stretches
// left to right, who holds each, the pool of unclaimed slots, everyone's hand and the warnings. It re-reads itself
// every 4 seconds (see useSetterDay), so a claim on one phone shows up on the others.
import { Link, useParams } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { SetterDaySchema, type SetterClimb, type SetterDay } from '@vekt/shared';
import { KEYS, SetterError, call, useSetterDay, useSetterGym } from './api';
import { handsOf, poolOf, type DayWall } from './board/board';
import { Hands } from './board/Hands';
import { WallBoard, type BoardActions } from './board/WallBoard';
import { gradeLabel } from './grades';
import { Note, SetterShell, primary } from './SetterShell';

const longDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');

/** Bars for the day's climbs per grade, V0 up to the highest planned. */
function MiniSpread({ day }: { day: SetterDay }) {
  const counts = new Map<number, number>();
  for (const w of day.walls) for (const c of w.set?.climbs ?? []) if (!c.stripped && c.grade !== null) counts.set(c.grade, (counts.get(c.grade) ?? 0) + 1);
  const top = Math.max(0, ...counts.keys());
  const max = Math.max(1, ...counts.values());
  return (
    <div className="flex h-8 items-end gap-0.5" role="img" aria-label={`Climbs per grade: ${[...counts].sort((a, b) => a[0] - b[0]).map(([g, n]) => `V${g} ${n}`).join(', ') || 'none'}`}>
      {Array.from({ length: top + 1 }, (_, g) => (
        <div key={g} className="w-2 rounded-t bg-fg" style={{ height: counts.get(g) ? `${Math.max(3, Math.round(((counts.get(g) ?? 0) / max) * 32))}px` : '2px', opacity: counts.get(g) ? 1 : 0.2 }} />
      ))}
    </div>
  );
}

function Board({ slug, day, admin }: { slug: string; day: SetterDay; admin: boolean }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [highlighted, setHighlighted] = useState<string[]>([]);
  const colorName = new Map(day.colors.map((c) => [c.id, c.name.toLowerCase()]));
  const key = KEYS.day(slug, day.date);

  const run = async (request: () => Promise<unknown>, took: string) => {
    setBusy(true);
    setError(null);
    try {
      qc.setQueryData(key, SetterDaySchema.parse(await request()));
    } catch (e) {
      const code = e instanceof SetterError ? e.code : '';
      if (code === 'taken') setError(`${(e as SetterError).holder ?? 'Someone'} took ${took} a moment ago.`);
      else if (code === 'not_your_stretch') setError('That stretch isn’t yours.');
      else if (code === 'not_yours') setError('That climb isn’t yours.');
      else if (code === 'not_pending') setError('That wall is already live.');
      else if (code !== 'place_full' && code !== 'use_move') setError('That didn’t go through. Try again.');
      if (e instanceof SetterError) await qc.invalidateQueries({ queryKey: key }); // someone changed it first: show how it stands
    } finally {
      setBusy(false);
    }
  };
  const post = (path: string, body: unknown = {}) => () => call('POST', path, body);
  const that = (c: SetterClimb) => `that ${colorName.get(c.colorId ?? '') ?? 'unpainted'} ${gradeLabel(c.grade)}`;

  const on: BoardActions = {
    claim: (w, n) => run(post(`/sets/${w.set!.id}/stretches/${n}/claim`), 'that stretch'),
    releaseStretch: (w, n) => {
      const held = w.set!.climbs.some((c) => !c.stripped && c.stretch === n && c.claimedBy !== null);
      if (held && !window.confirm('Release this stretch? Its slots go back to the pool.')) return Promise.resolve();
      return run(post(`/sets/${w.set!.id}/stretches/${n}/release`), 'that stretch');
    },
    take: (_w, c, stretch, pos, tag) => run(post(`/climbs/${c.id}/take`, { stretch, pos, tag }), that(c)),
    move: (c, pos) => run(post(`/climbs/${c.id}/move`, { pos }), that(c)),
    setStyle: (c, tag) => run(post(`/climbs/${c.id}/style`, { tag }), that(c)),
    releaseSlot: (c) => run(post(`/climbs/${c.id}/release`), that(c)),
  };

  const walls: DayWall[] = day.walls.filter((w) => w.set);
  const poolLeft = walls.filter((w) => w.set?.status === 'pending').reduce((n, w) => n + poolOf(w).length, 0);
  const structures = [...new Set(walls.map((w) => w.structure))];
  const warned = new Set(day.warnings.flatMap((w) => w.slotIds));
  const lit = new Set(highlighted);
  const toggle = (ids: string[]) => setHighlighted(ids.join() === highlighted.join() ? [] : ids);

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_260px] lg:gap-8 lg:px-8">
      <div>
        <header className="flex flex-col gap-2 border-b border-hair px-4 py-3 lg:px-0">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-[17px] font-semibold">{longDay(day.date)} · {structures.join(', ')}</h2>
            <span className={`shrink-0 text-[15px] ${day.warnings.length ? 'font-semibold text-ink-vermilion-text' : 'text-fg-muted'}`}>
              {day.warnings.length === 0 ? 'No warnings' : `${day.warnings.length} ${day.warnings.length === 1 ? 'warning' : 'warnings'}`}
            </span>
          </div>
          <div className="flex items-end justify-between gap-3">
            <MiniSpread day={day} />
            <span className="text-[15px] tabular-nums text-fg-muted">pool {poolLeft} left</span>
          </div>
        </header>
        {error && <p className="px-4 py-3 text-[15px] text-ink-vermilion-text lg:px-0" role="alert">{error}</p>}
        <div className="lg:grid lg:grid-cols-2 lg:gap-6">
          {walls.map((w) => (
            <WallBoard key={w.id} day={day} wall={w} slug={slug} admin={admin} busy={busy} highlighted={lit} warned={warned} on={on} />
          ))}
        </div>
        <section aria-label="Warnings" className="border-t border-hair px-4 py-4 lg:px-0">
          <h2 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-fg-muted">Warnings</h2>
          {day.warnings.length === 0 ? (
            <p className="text-[15px] text-fg-muted">Nothing to warn about.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {day.warnings.map((w) => (
                <li key={`${w.kind}|${w.slotIds.join(',')}`}>
                  <button type="button" aria-pressed={w.slotIds.join() === highlighted.join()} onClick={() => toggle(w.slotIds)} className="min-h-11 w-full rounded-lg border border-hair px-3 py-2 text-left text-[15px] text-ink-vermilion-text aria-pressed:border-fg">
                    {w.text}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <aside className="border-t border-hair lg:sticky lg:top-0 lg:self-start lg:border-t-0 lg:pt-3">
        <Hands hands={handsOf(day)} me={day.me} />
      </aside>
    </div>
  );
}

export function BoardScreen() {
  const { gym: slug, date } = useParams({ strict: false }) as { gym: string; date: string };
  const gym = useSetterGym(slug);
  const day = useSetterDay(slug, date);
  const title = 'Today’s board';
  const back = { to: `/setter/${slug}`, label: 'What’s due' };
  if (gym.isPending || day.isPending) return <SetterShell title={title} back={back}><Note>Loading…</Note></SetterShell>;
  if (!gym.data) return <SetterShell title={title} back={back}><Note>You don’t have access to this gym, or it doesn’t exist.</Note></SetterShell>;
  const g = gym.data;
  const shell = { slug: g.slug, name: g.name, role: g.role };
  if (!g.runByVekt) return <SetterShell gym={shell} title={title} back={back}><Note>This gym’s climbs still come from Plastic.</Note></SetterShell>;
  if (!day.data) return <SetterShell gym={shell} title={title} back={back}><Note>The board didn’t load. Reload and try again.</Note></SetterShell>;
  if (!day.data.walls.some((w) => w.set)) {
    return (
      <SetterShell gym={shell} title={title} back={back}>
        <div className="flex flex-col items-start gap-4 px-4 py-6 lg:px-8">
          <p className="text-[15px]">Nothing is planned for {longDay(date)}.</p>
          <Link to="/setter/$gym/plan" params={{ gym: slug }} search={{ date }} className={primary}>
            Plan this day
          </Link>
        </div>
      </SetterShell>
    );
  }
  return (
    <SetterShell gym={shell} title={title} back={back}>
      <Board slug={slug} day={day.data} admin={g.role === 'admin'} />
    </SetterShell>
  );
}
