// Round 3, track R, on the wall screen under the set notes. At a gym with rope walls: a head setter sets a wall's kind,
// anchors and routes per anchor (and the gym's rope rotation); on a rope wall everyone sees the set's routes by anchor
// with the lead / top-rope filter, and can strip by anchor. At a boulder-only gym it renders nothing.
import { useState } from 'react';
import { anchorLayout, defaultPlaces, gradeLabelOf, gymInfo, isGymSlug, realGymSlug, ROPE_LIMIT_WEEKS, ROPE_TARGET_WEEKS, type SetterRole, type SetterSet, type SetterWall, type WallKind } from '@vekt/shared';
import { pill } from '../../design/pill';
import { useSetterGym } from '../api';
import { saveRopeRotation, saveWallRope, useSetterRopes } from '../apiRopes';
import { chip, input } from '../fields';
import { Sheet } from '../Sheet';
import { primary } from '../SetterShell';
import { Swatch } from '../Swatch';
import { routesByAnchor, type LeadFilter } from '../wallList';
import { StripByAnchor } from './StripByAnchor';

type Props = { slug: string; role: SetterRole; wall: SetterWall; set: SetterSet | null; refresh: () => void };

const FILTERS: { id: LeadFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'lead', label: 'Lead only' },
  { id: 'toprope', label: 'Top rope' },
];

function RopeSettings({ slug, wall, kind, start, end, places, staleWeeksRope, limitWeeksRope, onClose, onSaved }: { slug: string; wall: SetterWall; kind: WallKind; start: number | null; end: number | null; places: number[] | null; staleWeeksRope: number | null; limitWeeksRope: number | null; onClose: () => void; onSaved: () => void }) {
  const [k, setK] = useState<WallKind>(kind);
  const [from, setFrom] = useState(String(start ?? 1));
  const [to, setTo] = useState(String(end ?? 8));
  const range = (() => {
    const [a, b] = [Number(from), Number(to)];
    return Number.isInteger(a) && Number.isInteger(b) && a >= 0 && b >= a && b - a < 60 ? { a, b } : null;
  })();
  // Per-anchor counts: the stored ones while the range is unchanged, else the 1, 2, 1, 2 pattern for the new range.
  const [counts, setCounts] = useState<number[]>(() => anchorLayout(start ?? 1, end ?? 8, places)?.places ?? defaultPlaces(1, 8));
  const shown = range && counts.length === range.b - range.a + 1 ? counts : range ? defaultPlaces(range.a, range.b) : [];
  const [rotation, setRotation] = useState(staleWeeksRope == null ? '' : String(staleWeeksRope));
  const [limit, setLimit] = useState(limitWeeksRope == null || limitWeeksRope === ROPE_LIMIT_WEEKS ? '' : String(limitWeeksRope));
  const weeksOf = (t: string) => (t.trim() === '' ? null : Number(t));
  const aim = weeksOf(rotation);
  const cap = weeksOf(limit);
  const turnoverOk = (aim === null || aim >= 1) && (cap === null || cap >= 1) && (aim ?? ROPE_TARGET_WEEKS) <= (cap ?? ROPE_LIMIT_WEEKS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const pattern = range ? defaultPlaces(range.a, range.b) : [];
      const custom = shown.some((n, i) => n !== pattern[i]);
      await saveWallRope(wall.id, k === 'rope' && range ? { kind: 'rope', anchorStart: range.a, anchorEnd: range.b, places: custom ? (shown as (1 | 2)[]) : null } : { kind: k, anchorStart: null, anchorEnd: null, places: null });
      if (aim !== staleWeeksRope || (cap ?? ROPE_LIMIT_WEEKS) !== (limitWeeksRope ?? ROPE_LIMIT_WEEKS)) await saveRopeRotation(slug, aim, cap ?? ROPE_LIMIT_WEEKS);
      onSaved();
      onClose();
    } catch {
      setError('That didn’t save. Check the anchors and try again.');
      setBusy(false);
    }
  };
  return (
    <Sheet label="Rope wall settings" onClose={onClose}>
      <h2 className="text-[17px] font-semibold">{wall.name}</h2>
      <div className="flex gap-2" role="group" aria-label="Wall kind">
        {(['boulder', 'rope'] as const).map((x) => (
          <button key={x} type="button" className={`${chip} min-h-11`} aria-pressed={k === x} onClick={() => setK(x)}>
            {x === 'rope' ? 'Rope wall' : 'Boulder wall'}
          </button>
        ))}
      </div>
      {k === 'rope' && (
        <>
          <div className="flex gap-3">
            <label className="flex flex-1 flex-col gap-1 text-[15px] font-semibold">
              First anchor
              <input className={input} inputMode="numeric" value={from} onChange={(e) => setFrom(e.target.value.replace(/\D/g, ''))} />
            </label>
            <label className="flex flex-1 flex-col gap-1 text-[15px] font-semibold">
              Last anchor
              <input className={input} inputMode="numeric" value={to} onChange={(e) => setTo(e.target.value.replace(/\D/g, ''))} />
            </label>
          </div>
          {range ? (
            <fieldset className="flex flex-col gap-2">
              <legend className="pb-1 text-[15px] font-semibold">Routes per anchor</legend>
              <p className="text-[13px] text-fg-muted">Tap an anchor to switch it between 1 and 2 routes.</p>
              <div className="flex flex-wrap gap-2">
                {shown.map((n, i) => (
                  <button
                    key={i}
                    type="button"
                    className={`${chip} min-h-11 min-w-14 tabular-nums`}
                    aria-pressed={n === 2}
                    aria-label={`Anchor ${range.a + i}: ${n} ${n === 1 ? 'route' : 'routes'}`}
                    onClick={() => setCounts(shown.map((x, j) => (j === i ? (x === 1 ? 2 : 1) : x)))}
                  >
                    {range.a + i}
                    <span className="ml-1 font-normal opacity-70">· {n}</span>
                  </button>
                ))}
              </div>
              <p className="text-[13px] text-fg-muted">{shown.reduce((s, n) => s + n, 0)} routes: each setter takes two, on one anchor or across two.</p>
            </fieldset>
          ) : (
            <p className="text-[15px] text-ink-vermilion-text">The last anchor has to be the first or later.</p>
          )}
          <fieldset className="flex flex-col gap-2">
            <legend className="pb-1 text-[15px] font-semibold">Rope walls’ turnover, in weeks (whole gym)</legend>
            <div className="flex gap-3">
              <label className="flex flex-1 flex-col gap-1 text-[15px] font-semibold">
                Aim
                <input className={input} inputMode="numeric" placeholder={String(ROPE_TARGET_WEEKS)} value={rotation} onChange={(e) => setRotation(e.target.value.replace(/\D/g, ''))} />
              </label>
              <label className="flex flex-1 flex-col gap-1 text-[15px] font-semibold">
                Limit
                <input className={input} inputMode="numeric" placeholder={String(ROPE_LIMIT_WEEKS)} value={limit} onChange={(e) => setLimit(e.target.value.replace(/\D/g, ''))} />
              </label>
            </div>
            {turnoverOk ? (
              <p className="text-[13px] text-fg-muted">A rope set turns orange at half the aim and red at the limit. A wall with its own rotation on Targets keeps it.</p>
            ) : (
              <p className="text-[15px] text-ink-vermilion-text">The limit has to be the aim or later.</p>
            )}
          </fieldset>
        </>
      )}
      {error && <p className="text-[15px] text-ink-vermilion-text" role="alert">{error}</p>}
      <button type="button" className={primary} disabled={busy || (k === 'rope' && (!range || !turnoverOk))} onClick={() => void save()}>
        Save
      </button>
      <button type="button" className="min-h-11 text-[15px] font-semibold text-fg-muted" onClick={onClose}>
        Cancel
      </button>
    </Sheet>
  );
}

export function WallRopeControls({ slug, role, wall, set, refresh }: Props) {
  const ropes = useSetterRopes(slug);
  const gym = useSetterGym(slug);
  const [editing, setEditing] = useState(false);
  const [filter, setFilter] = useState<LeadFilter>('all');
  const real = realGymSlug(slug); // a practice copy has its real gym's disciplines
  const hasRopes = isGymSlug(real) && gymInfo(real).disciplines.includes('rope');
  const w = ropes.data?.walls.find((x) => x.id === wall.id);
  if (!hasRopes || !ropes.data || !w) return null;
  const admin = role === 'admin';
  const layout = w.kind === 'rope' ? anchorLayout(w.anchorStart, w.anchorEnd, w.places) : null;
  const colors = new Map((gym.data?.colors ?? []).map((c) => [c.id, c]));
  const rows = set ? routesByAnchor(set.climbs, ropes.data.climbs, filter) : [];
  const all = set ? routesByAnchor(set.climbs, ropes.data.climbs, 'all') : [];
  const counts: Record<number, number> = {};
  for (const r of all) if (r.anchor != null) counts[r.anchor] = (counts[r.anchor] ?? 0) + 1;
  const anchors = layout ? Array.from({ length: layout.end - layout.start + 1 }, (_, i) => layout.start + i) : [];
  const saved = () => {
    void ropes.refetch();
    refresh();
  };

  return (
    <section aria-label="Rope wall" className="flex flex-col gap-3 border-b border-hair px-4 pb-4 lg:px-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="text-[15px]">
          {w.kind === 'rope' ? (
            <>
              <span className="font-semibold">Rope wall</span>
              <span className="text-fg-muted">{layout ? ` · anchors ${layout.start} to ${layout.end} · ${layout.places.join(', ')} routes` : ' · no anchors yet'}</span>
            </>
          ) : (
            <span className="text-fg-muted">Boulder wall</span>
          )}
        </p>
        {admin && (
          <button type="button" className={`${pill} ml-auto`} onClick={() => setEditing(true)}>
            {w.kind === 'rope' ? 'Anchors…' : 'Make a rope wall…'}
          </button>
        )}
      </div>

      {w.kind === 'rope' && set && all.length > 0 && (
        <section aria-label="Routes by anchor" className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Lead or top rope">
            {FILTERS.map((f) => (
              <button key={f.id} type="button" className={`${chip} min-h-11`} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                {f.label}
              </button>
            ))}
          </div>
          {rows.length === 0 ? (
            <p className="text-[15px] text-fg-muted">{filter === 'lead' ? 'No lead-only routes.' : 'Every route is lead only.'}</p>
          ) : (
            <table className="w-full text-left text-[15px]">
              <thead className="text-[13px] text-fg-muted">
                <tr>
                  <th className="w-20 py-1 font-semibold">Anchor</th>
                  <th className="py-1 font-semibold">Route</th>
                  <th className="py-1 text-right font-semibold">Rope</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hair">
                {rows.map((r) => {
                  const k = colors.get(r.climb.colorId ?? '');
                  return (
                    <tr key={r.climb.id}>
                      <td className="py-2 font-semibold tabular-nums">{r.anchor ?? '–'}</td>
                      <td className="py-2">
                        <span className="flex items-center gap-2">
                          <Swatch color={k} small />
                          <span className="font-semibold tabular-nums">{gradeLabelOf(r.climb.grade, 'rope')}</span>
                          <span className="text-fg-muted">{k?.name.toLowerCase() ?? 'no colour'}</span>
                        </span>
                      </td>
                      <td className="py-2 text-right text-fg-muted">{r.leadOnly ? 'Lead only' : 'Lead or TR'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
      )}

      {w.kind === 'rope' && set?.status === 'current' && anchors.length > 0 && <StripByAnchor setId={set.id} anchors={anchors} counts={counts} onDone={saved} />}

      {editing && (
        <RopeSettings
          slug={slug}
          wall={wall}
          kind={w.kind}
          start={w.anchorStart}
          end={w.anchorEnd}
          places={w.places}
          staleWeeksRope={ropes.data.staleWeeksRope}
          limitWeeksRope={ropes.data.limitWeeksRope}
          onClose={() => setEditing(false)}
          onSaved={saved}
        />
      )}
    </section>
  );
}
