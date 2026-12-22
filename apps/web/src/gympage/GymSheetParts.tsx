// The map-first gym sheet's insides (2026-12-14): the gym's numbers, its spray walls, recent sets, opening hours and each
// wall's last reset. Data: the gym page (/api/gyms/:slug/page, signed in), the gym payload the map already holds
// (['gym', slug], walls and their set start) and the spray list. Wall ages are dates, never "due". Built from the sheet kit
// (design/sheetKit.tsx); mapfirst/sheets/GymSheet.tsx puts them in a GlassSheet. Router-free: links go through `go`.
import { useQuery } from '@tanstack/react-query';
import { gymInfo, isGymSlug, pieceName, type GymClimb, type GymNewsItem, type GymPage, type GymSlug } from '@vekt/shared';
import { holdLook, type Family, type HoldLook } from '../map/holdLook';
import { useState, type ReactNode } from 'react';
import { SheetHeadButton, SheetRow, SheetRows } from '../design/sheetKit';
import { fetchGym, noRetryIfMissing } from '../gym/fetchGym';
import { shortDate } from '../map/territoryCopy';
import { onboardingHref } from '../screens/Onboarding';
import { useMe } from '../session';
import { AddSprayWallSheet } from '../spray/AddSprayWallSheet';
import { angleLine, wallCount } from '../spray/copy';
import { useSprayList } from '../spray/useSpray';
import { signedOut } from './api';
import { climbsLine, pushLine, setLine } from './copy';
import { openLine, weekRows } from './hours';
import { useFollowGym, useGymPage } from './useGymPage';

type GymNewsSet = Extract<GymNewsItem, { kind: 'set' }>;
/** Recent sets shown; the rest are on the map. */
export const RECENT_SETS = 5;

/** A group's heading, tucked close to its rows (SheetRows brings its own top margin). */
const Heading = ({ children }: { children: ReactNode }) => <h3 className="type-label mx-5 mt-7 -mb-3 text-[#8E8D95]">{children}</h3>;
const Quiet = ({ children, alert = false }: { children: ReactNode; alert?: boolean }) => (
  <p role={alert ? 'alert' : undefined} className="type-body mx-5 mt-4 text-fg-muted">{children}</p>
);

/** A row that only states something (an hour, a set, a wall's last reset with no map to glide): the kit row's look with no tap. */
function Fact({ title, value, sub, data }: { title: string; value?: string; sub?: string; data?: string }) {
  return (
    <div data-row={data} className={`flex items-center gap-3 px-4 ${sub ? 'min-h-[60px] py-2' : 'h-[50px]'}`}>
      {sub ? (
        <span className="min-w-0 flex-1">
          <span className="block text-[16px]">{title}</span>
          <span className="block text-[13px] text-fg-muted">{sub}</span>
        </span>
      ) : (
        <span className="flex-1 text-[16px]">{title}</span>
      )}
      {value !== undefined && <span className="text-[15px] text-fg-muted tabular-nums">{value}</span>}
    </div>
  );
}

function useGymData(slug: string) {
  const me = useMe();
  const known = isGymSlug(slug);
  const ok = me.data?.profileComplete === true;
  const page = useGymPage(slug, ok && known);
  const gym = useQuery({ queryKey: ['gym', slug], queryFn: () => fetchGym(slug as GymSlug), enabled: known, retry: noRetryIfMissing, staleTime: 60_000 });
  return { me, known, ok, page, gym };
}

/** The gym's name and, once the page is in, whether it is open now. */
export function GymSheetHeader({ slug, onClose, title, now = Date.now() }: { slug: string; onClose: () => void; title?: ReactNode; now?: number }) {
  const { page } = useGymData(slug);
  const hours = page.data?.hours ?? null;
  const line = hours ? openLine(hours, now) : '';
  return (
    <div className="flex items-center gap-3 px-5 pt-3 pb-1">
      <div className="min-w-0 flex-1">
        <h2 className="type-title truncate">{title ?? (isGymSlug(slug) ? gymInfo(slug).name : 'Gym')}</h2>
        {line && <p data-open-line className="mt-1 text-[15px] text-fg-muted">{line}</p>}
      </div>
      <div className="flex gap-2">
        <SheetHeadButton name="close" icon="close" label="Close" onTap={onClose} />
      </div>
    </div>
  );
}

/** Family order up a bar, so the same colour sits at the same height in every bar; neutrals at the foot keep the tops in colour. */
const FAMILY_ORDER: Family[] = ['black', 'grey', 'white', 'red', 'salmon', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink'];
const BAR_MAX = 72;

/** One bar per V grade, stacked in the climbs' hold colours (owner 2026-12-16: the numbers alone felt bare). A tap names a bar. */
export function GradeSpread({ climbs }: { climbs: GymClimb[] }) {
  const [picked, setPicked] = useState<number | null>(null);
  const graded = climbs.filter((c) => c.gradeNumeric !== null);
  if (graded.length === 0) return null;
  const top = Math.max(...graded.map((c) => Math.floor(c.gradeNumeric!)));
  const bars = Array.from({ length: top + 1 }, (_, g) => {
    const at = graded.filter((c) => Math.floor(c.gradeNumeric!) === g);
    const byFamily = new Map<Family, { n: number; look: HoldLook }>();
    for (const c of at) {
      const look = holdLook(c.holdColor);
      const e = byFamily.get(look.family);
      if (e) e.n++;
      else byFamily.set(look.family, { n: 1, look });
    }
    const parts = FAMILY_ORDER.flatMap((f) => (byFamily.has(f) ? [{ family: f, ...byFamily.get(f)! }] : []));
    return { g, n: at.length, parts };
  });
  const most = Math.max(...bars.map((b) => b.n));
  const caption = picked === null ? `${graded.length} graded climbs` : `V${picked} · ${climbsLine(bars[picked]!.n)}`;
  return (
    <div data-grade-spread className="mx-5 mt-6">
      <div className="flex items-baseline justify-between">
        <span className="type-label text-[#8E8D95]">Grades</span>
        <span data-grade-caption className="text-[13px] text-fg-muted tabular-nums">{caption}</span>
      </div>
      <div className="mt-3 flex items-end gap-[3px]" style={{ height: BAR_MAX }}>
        {bars.map((b) => (
          <button
            key={b.g}
            type="button"
            aria-label={`V${b.g}: ${climbsLine(b.n)}`}
            aria-pressed={picked === b.g}
            data-grade-bar={b.g}
            onClick={() => setPicked(picked === b.g ? null : b.g)}
            className="flex h-full min-w-0 flex-1 cursor-pointer flex-col-reverse items-stretch gap-[2px] [-webkit-tap-highlight-color:transparent]"
            style={{ opacity: picked === null || picked === b.g ? 1 : 0.35, transition: 'opacity 160ms ease-out' }}
          >
            {b.n === 0 ? (
              <span className="h-[2px] rounded-full bg-white/10" />
            ) : (
              b.parts.map((p, i) => (
                <span
                  key={p.family}
                  className={i === b.parts.length - 1 ? 'rounded-t-[4px]' : ''}
                  style={{ height: Math.max(2, (p.n / most) * (BAR_MAX - 2 * b.parts.length)), background: p.look.background, boxShadow: p.family === 'black' ? `inset 0 0 0 1px ${p.look.edge}` : undefined }}
                />
              ))
            )}
          </button>
        ))}
      </div>
      <div className="mt-1.5 flex gap-[3px]">
        {bars.map((b) => (
          <span key={b.g} className={`flex-1 text-center text-[11px] tabular-nums ${picked === b.g ? 'text-fg' : 'text-fg-muted'}`}>
            {b.g}
          </span>
        ))}
      </div>
    </div>
  );
}

function Numbers({ items }: { items: [string, string][] }) {
  return (
    <div data-gym-numbers className={`mt-4 grid px-5 ${items.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
      {items.map(([n, k]) => (
        <div key={k}>
          <div className="type-number tabular-nums">{n}</div>
          <div className="type-caption mt-1.5 text-fg-muted">{k}</div>
        </div>
      ))}
    </div>
  );
}

function SprayRows({ slug, go }: { slug: string; go: (href: string) => void }) {
  const q = useSprayList(slug);
  const [adding, setAdding] = useState(false);
  if (q.isPending) return <Quiet>Loading spray walls</Quiet>;
  if (q.isError || !q.data) return null;
  const { walls, canAdd, canEdit } = q.data;
  if (walls.length === 0 && !canAdd) return null;
  const open = (id: string) => go(`/spray/${encodeURIComponent(id)}`);
  return (
    <>
      <Heading>Spray walls</Heading>
      <SheetRows>
        {walls.map((w) => (
          <SheetRow key={w.id} title={w.name} sub={`${angleLine(w.angleDeg)} · ${canEdit && w.status === 'draft' ? 'Draft' : wallCount(w.problemCount)}`} onTap={() => open(w.id)} data={`spray-wall-${w.id}`} />
        ))}
        {canAdd && <SheetRow title="Add a spray wall" onTap={() => setAdding(true)} data="add-spray-wall" />}
      </SheetRows>
      {adding && (
        <AddSprayWallSheet
          slug={slug}
          onClose={() => setAdding(false)}
          onDone={(wall) => {
            setAdding(false);
            open(wall.id);
          }}
        />
      )}
    </>
  );
}

function FollowRow({ page, slug, name }: { page: GymPage; slug: string; name: string }) {
  const { follow, busy, error } = useFollowGym(slug);
  return (
    <>
      <SheetRows>
        {page.home ? (
          <SheetRow title="Your home gym" sub="New sets here show in your inbox." chevron={false} data="home-gym" />
        ) : (
          <SheetRow title={`Follow ${name}`} sub={pushLine} checked={page.following} onTap={busy ? undefined : () => follow(!page.following)} data="follow" />
        )}
      </SheetRows>
      {error && <Quiet alert>{error}</Quiet>}
    </>
  );
}

/** Everything under the header. `onWall` (optional) makes the wall and set rows glide the map to that wall. */
export function GymSheetBody({ slug, go, onWall }: { slug: string; go: (href: string) => void; onWall?: (wallId: string) => void }) {
  const { me, known, ok, page, gym } = useGymData(slug);
  const name = isGymSlug(slug) ? gymInfo(slug).name : 'this gym';
  // Newest reset first; a stripped wall (no set) last.
  const walls = [...(gym.data?.walls ?? [])].sort((a, b) => (b.setStartedAt ?? -1) - (a.setStartedAt ?? -1));
  const wallTap = (id: string) => (onWall ? () => onWall(id) : undefined);
  // Three numbers either way, so the row stays balanced: signed in, the third is new this week; signed out, the hardest grade.
  const grades = (gym.data?.climbs ?? []).flatMap((c) => (c.gradeNumeric === null ? [] : [Math.floor(c.gradeNumeric)]));
  const third: [string, string] | null = page.data
    ? [String(page.data.newThisWeekTotal), 'New this week']
    : grades.length > 0
      ? [`V${Math.max(...grades)}`, 'Hardest']
      : null;
  const numbers: [string, string][] = gym.data ? [[String(gym.data.climbs.length), 'Climbs'], [String(walls.length), 'Walls'], ...(third ? [third] : [])] : [];

  // Who is signed in could not be read (API down): the page query never runs, so it would load for good.
  const meFailed = me.isError && !me.data;
  let pageBody: ReactNode;
  if (!known || page.data === null) pageBody = <Quiet>This gym isn't available.</Quiet>;
  else if ((!me.isPending && !me.isError && !ok) || signedOut(page.error))
    pageBody = (
      <>
        <Quiet>Sign in to see the hours, recent sets and spray walls.</Quiet>
        <SheetRows>
          <SheetRow title={me.data ? 'Finish your profile' : 'Sign in'} onTap={() => go(onboardingHref(`/gym/${slug}`))} data="sign-in" />
        </SheetRows>
      </>
    );
  else if (me.isPending || (page.isPending && !meFailed)) pageBody = <Quiet>Loading the gym page</Quiet>;
  else if (page.isError || !page.data)
    pageBody = (
      <>
        <Quiet alert>Couldn't load the gym page.</Quiet>
        <SheetRows>
          <SheetRow title="Try again" onTap={() => void (meFailed ? me.refetch() : page.refetch())} data="retry" />
        </SheetRows>
      </>
    );
  else {
    const p = page.data;
    const sets = p.news.filter((n): n is GymNewsSet => n.kind === 'set').slice(0, RECENT_SETS);
    pageBody = (
      <>
        <SprayRows slug={slug} go={go} />
        <Heading>Recent sets</Heading>
        {sets.length === 0 ? (
          <Quiet>No new sets in the last 30 days.</Quiet>
        ) : (
          <SheetRows>
            {sets.map((s) =>
              onWall ? (
                <SheetRow key={s.id} title={setLine(s)} sub={`${climbsLine(s.climbs)} · ${shortDate(s.at)}`} onTap={wallTap(s.wallId)} data={`set-${s.wallId}`} />
              ) : (
                <Fact key={s.id} title={setLine(s)} sub={`${climbsLine(s.climbs)} · ${shortDate(s.at)}`} data={`set-${s.wallId}`} />
              ),
            )}
          </SheetRows>
        )}
        {p.hours && (
          <>
            <Heading>Hours</Heading>
            <SheetRows>
              {weekRows(p.hours.days).map((r, i) => (
                <Fact key={r.days} title={r.days} value={r.hours} data={`hours-${i}`} />
              ))}
            </SheetRows>
          </>
        )}
      </>
    );
  }

  return (
    <div data-gym-sheet-body={slug}>
      {numbers.length > 0 && <Numbers items={numbers} />}
      {gym.data && <GradeSpread climbs={gym.data.climbs} />}
      {pageBody}
      {walls.length > 0 && (
        <>
          <Heading>Last reset</Heading>
          <SheetRows>
            {walls.map((w) => {
              const title = isGymSlug(slug) ? pieceName(slug, w.name) : w.name;
              const value = w.setStartedAt ? shortDate(w.setStartedAt) : 'Stripped';
              return onWall ? <SheetRow key={w.id} title={title} value={value} onTap={wallTap(w.id)} data={`wall-${w.id}`} /> : <Fact key={w.id} title={title} value={value} data={`wall-${w.id}`} />;
            })}
          </SheetRows>
        </>
      )}
      {page.data && <FollowRow page={page.data} slug={slug} name={name} />}
    </div>
  );
}
