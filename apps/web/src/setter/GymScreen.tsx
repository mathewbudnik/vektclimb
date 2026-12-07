// /setter/$gym: every wall with its set date and climb count, like Plastic's gym overview. Walls older than the
// gym's rotation are marked, as are walls with a pending set.
import { Link, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { call, day, useRefreshSetter, useSetterGym } from './api';
import { Note, SetterShell, primary } from './SetterShell';

function Adopt({ slug, name }: { slug: string; name: string }) {
  const refresh = useRefreshSetter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const adopt = async () => {
    if (!window.confirm(`Run ${name} in VEKT? Plastic stops updating this gym's climbs in VEKT, and setters edit them here instead.`)) return;
    setBusy(true);
    setFailed(false);
    try {
      await call('POST', `/gyms/${slug}/adopt`, {});
      await refresh();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col gap-3 border-b border-hair px-4 py-4 lg:px-8">
      <p className="text-[15px]">
        {name}’s climbs come from Plastic. Running the gym in VEKT copies today’s climbs over and stops the Plastic sync for this gym.
      </p>
      <button type="button" className={`${primary} self-start`} disabled={busy} onClick={adopt}>
        Run this gym in VEKT
      </button>
      {failed && <p className="text-[15px] text-ink-vermilion-text" role="alert">That didn’t go through. Reload and try again.</p>}
    </div>
  );
}

export function GymScreen() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const gym = useSetterGym(slug);
  if (gym.isPending) return <SetterShell title="Walls"><Note>Loading…</Note></SetterShell>;
  if (gym.isError || !gym.data) return <SetterShell title="Walls"><Note>You don’t have access to this gym, or it doesn’t exist.</Note></SetterShell>;
  const g = gym.data;
  const shell = { slug: g.slug, name: g.name, role: g.role };
  return (
    <SetterShell gym={shell} title="Walls">
      {!g.runByVekt && (g.role === 'admin' ? <Adopt slug={g.slug} name={g.name} /> : <Note>{g.name}’s climbs still come from Plastic. An admin can move the gym to VEKT.</Note>)}
      <table className="w-full text-left text-[15px]">
        <thead className="text-[13px] text-fg-muted">
          <tr className="border-b border-hair">
            <th className="py-2 pl-4 font-semibold lg:pl-8">Wall</th>
            <th className="py-2 font-semibold">Set</th>
            <th className="py-2 pr-4 text-right font-semibold lg:pr-8">Climbs</th>
          </tr>
        </thead>
        <tbody>
          {g.walls.map((w) => (
            <tr key={w.id} className="border-b border-hair">
              <td className="py-0 pl-4 lg:pl-8">
                <Link to="/setter/$gym/wall/$wall" params={{ gym: g.slug, wall: w.id }} className="flex min-h-12 items-center gap-2 font-semibold">
                  {w.name}
                  {w.pending && <span className="rounded-full bg-tile px-2 text-[12px] font-semibold">Pending</span>}
                </Link>
              </td>
              <td className={w.stale ? 'font-semibold text-ink-vermilion-text' : 'text-fg-muted'}>
                {w.setDate ? day(w.setDate) : '—'}
                {w.stale && <span className="sr-only"> (older than {g.staleWeeks} weeks)</span>}
              </td>
              <td className="pr-4 text-right tabular-nums lg:pr-8">{w.climbs}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {g.walls.some((w) => w.stale) && (
        <p className="px-4 py-3 text-[13px] text-fg-muted lg:px-8">Dates in red are older than {g.staleWeeks} weeks.</p>
      )}
    </SetterShell>
  );
}
