// The climb page: one climb's grade, wall, set date, setters, tags, crowd grade and who has sent it, with the same
// log, try and project actions as the wall sheet (same queues). A core screen: no XP, territory, scout, bounty or
// first-ascent content, whether the game is on or off. `ClimbView` is route-free (tests render it with the data
// mocked); `ClimbScreen` is the route.
import { useQueryClient } from '@tanstack/react-query';
import { Link, useParams, useRouter } from '@tanstack/react-router';
import { gradeLabelOf, holdName, isGymSlug, type ClimbPage, type GymSlug } from '@vekt/shared';
import { useState, type ReactNode } from 'react';
import { dayFor, earliestDay, gymToday, type LogWhen } from '../log/checkIn';
import { LogWhenPicker } from '../log/LogWhenPicker';
import { Frame } from '../design/Frame';
import { RemixIcon } from '../design/remixIcons';
import { pressFeedback } from '../design/haptics';
import { GYM_TZ, quiet } from '../feed/cards/parts';
import { useGym } from '../gym/GymContext';
import { LogResultLine, notices, type LogResult } from '../map/WallSheet';
import { shortDate } from '../map/territoryCopy';
import { TryStrip } from '../projects/TryStrip';
import { useClimbState, useProjectToggle, useTry } from '../projects/useClimbState';
import { TagOnly, tagRunFor } from '../log/TagOnly';
import type { TickRun } from '../log/TickMoment';
import { skillLabel } from '../log/tags';
import { cachedFix, useLogQueue, type LogOutcome } from '../log/useLogQueue';
import { ListsGate } from '../lists/AddToList';
import { useMe } from '../session';
import { MissingClimbLink } from '../missing/MissingClimbLink';
import { Sheet } from '../safety/PersonMenu';
import { ReportSheet } from '../safety/ReportSheet';
import { useNameFor } from '../safety/useNameFor';
import { useSent } from '../sent/useSent';
import { ClimbComments } from './ClimbComments';
import { ClimbTimer } from './ClimbTimer';
import { RatingPanel } from './RatingPanel';
import { climbPageKey, useClimbPage, type ClimbOffline } from './useClimbPage';

const link = 'vekt-press inline-flex min-h-11 items-center text-[15px] font-semibold underline underline-offset-4';
const band = 'h-2 shrink-0 bg-tile';

/** The map with this climb's wall open. */
export const mapHref = (wallId: string, gym: string): string => `/?wall=${encodeURIComponent(wallId)}&gym=${encodeURIComponent(gym)}`;

/** A log that saved nothing: it failed outright, or the server refused the send. Queued (saved offline) is not. */
export const sendFailed = (o: LogOutcome): boolean => o.status === 'failed' || (o.status === 'synced' && o.accepted.length === 0);

/** The map marks the history entry it opens this page from, so Back can pop to the open wall. */
export const cameFromMap = (state: unknown): boolean => (state as { from?: unknown } | null | undefined)?.from === 'map';

const asGym = (slug: string, fallback: GymSlug): GymSlug => (isGymSlug(slug) ? slug : fallback);

function Quiet({ children }: { children: ReactNode }) {
  return <div className="flex flex-col items-start gap-3 px-4 py-6">{children}</div>;
}

/** One dot, or two when the hold really has a second colour (the gym data repeats the first). */
export const dotColours = (first: string, second: string | null): string[] =>
  second && second.toLowerCase() !== first.toLowerCase() ? [first, second] : [first];

type Facts = Pick<ClimbPage, 'id' | 'wallId' | 'wallName' | 'grade' | 'holdColor' | 'holdColor2'>;

/** Colour dot(s), grade and hold name, then the wall. */
function Head({ c }: { c: Facts }) {
  const colour = holdName(c.holdColor);
  return (
    <div data-climb-head className="flex items-center gap-3 px-4 pt-5">
      <span className="flex shrink-0 -space-x-1.5" aria-hidden="true">
        {dotColours(c.holdColor, c.holdColor2).map((hex) => (
          <span key={hex} data-hold-dot className="size-5 rounded-full ring-1 ring-fg/50" style={{ backgroundColor: hex }} />
        ))}
      </span>
      <div className="flex min-w-0 flex-col">
        <h2 className="truncate text-[22px] leading-tight font-semibold">{[c.grade, colour].filter(Boolean).join(' ')}</h2>
        <p className="truncate text-[15px] text-fg-muted">{c.wallName}</p>
      </div>
    </div>
  );
}

/** Log send, Flash and the try and project strip, on the wall sheet's queues. */
function Actions({ c, gym, youSent, setDate }: { c: Facts; gym: GymSlug; youSent: boolean; setDate: number | null }) {
  const me = useMe();
  const qc = useQueryClient();
  const { log } = useLogQueue();
  const canLog = me.data?.profileComplete === true;
  const climbState = useClimbState(gym, canLog, me.data?.id).data?.climbs;
  const state = climbState?.[c.id];
  const hasProjects = Object.values(climbState ?? {}).some((x) => x.project);
  const sentIds = useSent(gym, canLog).data;
  const addTry = useTry(gym);
  const toggleProject = useProjectToggle(gym);
  const [done, setDone] = useState<'sent' | 'flash' | null>(null);
  const [result, setResult] = useState<LogResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [when, setWhen] = useState<LogWhen>('today');
  const [tagRun, setTagRun] = useState<TickRun | null>(null);
  const tries = state?.tries ?? 0;
  const sent = done !== null || youSent || Boolean(sentIds?.has(c.id));
  const name = `${c.grade} ${holdName(c.holdColor)}`.trim();

  if (!me.data) {
    return (
      <div data-climb-signin className="flex flex-col items-start px-4 pt-3">
        <Link to="/onboarding" className={link}>
          Sign in to log
        </Link>
      </div>
    );
  }
  if (!canLog) {
    return (
      <div data-climb-signin className="flex flex-col items-start px-4 pt-3">
        <Link to="/onboarding" className={link}>
          Finish your profile to log
        </Link>
      </div>
    );
  }

  async function onLog(flash: boolean) {
    if (busy || !me.data) return;
    setBusy(true);
    const isFlash = flash && tries === 0;
    const clientId = crypto.randomUUID();
    const tappedAt = Date.now();
    const day = dayFor(when, GYM_TZ);
    setWhen('today');
    setDone(isFlash ? 'flash' : 'sent');
    setResult({ sends: 1, xp: 0, state: 'syncing' });
    const outcome: LogOutcome = await log(
      [{ clientId, climbId: c.id, isFlash, isRepeat: false, tappedAt, ...(day ? { day } : {}), ...(tries > 0 ? { tries } : {}) }],
      // Today's position says nothing about an earlier day: that send goes out with none.
      day ? false : cachedFix(),
    ).catch(() => ({ status: 'failed' }) as const);
    void qc.invalidateQueries({ queryKey: climbPageKey(c.id) });
    setResult(outcome.status === 'synced' ? { sends: 1, xp: 0, state: 'saved', outcome } : { sends: 1, xp: 0, state: outcome.status, outcome });
    // Nothing was saved: take the Sent mark back (the notice below says why).
    if (sendFailed(outcome)) setDone(null);
    const run: TickRun = {
      id: tappedAt,
      wallId: c.wallId,
      wallName: c.wallName,
      sends: 1,
      startedAt: tappedAt,
      // Nothing is scouted from this page.
      scoutables: [{ clientId, climbId: c.id, grade: c.grade, holdName: holdName(c.holdColor), holdColor: c.holdColor, canScout: false, tries: tries > 0 ? tries : undefined, project: state?.project ?? false }],
    };
    setTagRun(tagRunFor(run, outcome));
    setBusy(false);
  }

  return (
    <div data-climb-actions className="flex flex-col gap-2 px-4 pt-3">
      <LogWhenPicker value={when} onChange={setWhen} min={earliestDay(setDate, GYM_TZ)} max={gymToday(GYM_TZ)} />
      {sent && (
        <p className="flex items-center gap-1.5 text-[15px] font-semibold text-yours">
          <RemixIcon name="check" className="size-5" />
          <span data-climb-sent-mark>{done === 'flash' ? 'Flashed' : 'Sent'}</span>
        </p>
      )}
      <div className="flex items-center gap-2">
        {/* On a sent climb Log send logs a repeat, as the wall sheet does. */}
        <button type="button" data-log-send disabled={busy} onPointerDown={() => pressFeedback('tick')} onClick={() => void onLog(false)} className="vekt-cta h-11 px-5 text-[15px]">
          Log send
        </button>
        {!sent && tries === 0 && (
          <button type="button" data-log-flash disabled={busy} onPointerDown={() => pressFeedback('tick')} onClick={() => void onLog(true)} className="vekt-chip px-3 text-[14px]">
            <RemixIcon name="flash" className="size-4" />
            <span>Flash</span>
          </button>
        )}
      </div>
      {result && <LogResultLine result={result} gameOn={false} />}
      {result && notices(result).map((n) => (
        <p key={n.code} role="status" data-climb-notice className="max-w-[44ch] text-[13px] leading-[1.35] text-fg-muted">
          {n.text}
        </p>
      ))}
      {/* TryStrip indents its row (pl-6) for the wall sheet's grid; this page has no such grid, so pull it back. */}
      <div className="-ml-6">
        <TryStrip
          climbId={c.id}
          name={name}
          tries={tries}
          project={state?.project ?? false}
          hasProjects={hasProjects}
          onTry={() => addTry.mutate({ climbId: c.id, delta: 1 })}
          onUndo={() => addTry.mutate({ climbId: c.id, delta: -1 })}
          onProject={(on) => toggleProject.mutate({ climbId: c.id, on })}
        />
      </div>
      {tagRun && me.data && <TagOnly key={tagRun.id} run={tagRun} userId={me.data.id} onDone={() => setTagRun(null)} />}
    </div>
  );
}

const tagList = (p: ClimbPage): string[] => [...new Set([...p.setterTags, ...p.climberTags.map((t) => t.tag)])].map((t) => skillLabel(t as never));

function Details({ p }: { p: ClimbPage }) {
  const nameFor = useNameFor();
  const tags = tagList(p);
  const senders = p.recentSenders;
  return (
    <>
      <div data-climb-facts className="flex flex-col gap-1 px-4 pt-4 text-[15px]">
        <p>{p.setDate ? `Set ${shortDate(p.setDate, GYM_TZ)}` : 'No set date'}</p>
        {p.setters.length > 0 && <p className="text-fg-muted">Set by {p.setters.join(', ')}</p>}
        {p.crowdGrade !== null && <p className="text-fg-muted">Crowd grade {gradeLabelOf(p.crowdGrade, p.kind)}</p>}
      </div>
      {tags.length > 0 && (
        <ul data-climb-tags aria-label="Tags" className="flex flex-wrap gap-1.5 px-4 pt-3">
          {tags.map((t) => (
            <li key={t} className="rounded-full bg-tile px-3 py-1 text-[13px]">
              {t}
            </li>
          ))}
        </ul>
      )}
      <div className={`${band} mt-5`} aria-hidden="true" />
      <section aria-label="Sends" className="flex flex-col">
        <h2 data-climb-sends className="px-4 pt-4 pb-1.5 text-[15px] font-semibold tabular-nums">
          {p.sends} {p.sends === 1 ? 'send' : 'sends'}
        </h2>
        {senders.length > 0 && (
          <ul className="flex flex-col">
            {senders.map((s) => (
              <li key={s.id} data-climb-sender={s.id} className="flex min-h-[52px] items-center gap-2.5 border-t border-hair px-4">
                <span className="min-w-0 flex-1 truncate text-[15px]">{nameFor(s.id, s.name)}</span>
                <span className={quiet}>{s.flash ? 'Flash · ' : ''}{shortDate(s.at, GYM_TZ)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

/** Only for a signed-in climber. */
function ReportGate({ id }: { id: string }) {
  const me = useMe();
  return me.data ? <ReportClimb id={id} /> : null;
}

/** A text button at the bottom: what's wrong with the climb goes to the setting crew. */
function ReportClimb({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <div data-climb-report className="flex flex-col items-start px-4 pt-4">
      <button type="button" onClick={() => setOpen(true)} className={`${link} text-fg-muted`}>
        Report this climb
      </button>
      {open && (
        <Sheet title="Report this climb" onClose={close}>
          <ReportSheet target={{ type: 'climb', id }} onDone={close} />
        </Sheet>
      )}
    </div>
  );
}

function Body({ id }: { id: string }) {
  const router = useRouter();
  const go = (href: string) => void router.navigate({ href });
  const state = useClimbPage(id);
  const { slug } = useGym();
  if (state.kind === 'loading') return <Quiet><p className="text-[15px] text-fg-muted" aria-busy="true">Loading the climb</p></Quiet>;
  if (state.kind === 'error')
    return (
      <Quiet>
        <p role="alert" className="text-[17px] font-semibold">Could not load this climb.</p>
        <button type="button" onClick={state.retry} className={link}>Try again</button>
      </Quiet>
    );
  if (state.kind === 'missing') return <Quiet><p data-climb-missing className="text-[17px] leading-[1.4]">This climb isn't available.</p></Quiet>;
  const offline = state.kind === 'offline';
  const c: ClimbOffline = offline ? state.climb : state.page;
  const p = offline ? null : state.page;
  // One tree for both: Actions keeps its place (and its done/result/tag state) when the view flips between them.
  return (
    <article data-climb-page={c.id} className="flex min-h-full shrink-0 flex-col">
      <Head c={c} />
      {offline ? (
        <p data-climb-offline className={`${quiet} px-4 pt-4`}>Details show when you're online</p>
      ) : p && !p.live ? (
        <p data-climb-retired className="px-4 pt-4 text-[17px] leading-[1.4]">This climb is no longer on the wall</p>
      ) : null}
      {!p || p.live ? <Actions c={c} gym={asGym(c.gymSlug, slug)} youSent={p?.youSent ?? false} setDate={p?.setDate ?? null} /> : null}
      {!p || p.live ? <ClimbTimer key={c.id} climbId={c.id} /> : null}
      {p?.live ? <ListsGate climbId={p.id} /> : null}
      {p && <RatingPanel p={p} />}
      {p && <Details p={p} />}
      {p && <ClimbComments p={p} go={go} />}
      {p?.live ? <ReportGate id={p.id} /> : null}
      {p && <MissingClimbLink gym={p.gymSlug} wallId={p.wallId} wallName={p.wallName} />}
    </article>
  );
}

/** The page for one climb id. Router-free: `back` is the back control. */
export function ClimbView({ id, back }: { id: string; back?: ReactNode }) {
  return (
    <Frame title="Climb" back={back}>
      <div className="absolute inset-0 flex flex-col overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-xl shrink-0 flex-col pb-6">
          <Body id={id} />
        </div>
      </div>
    </Frame>
  );
}

/** Back returns to the map with this climb's wall open: popping history when the map opened this page, else replacing this entry so Back doesn't loop. */
function BackButton({ back }: { back: () => void }) {
  return (
    <button type="button" aria-label="Back to the map" onClick={back} className="vekt-press grid size-11 place-items-center">
      <RemixIcon className="size-6" name="arrowLeft" />
    </button>
  );
}

export function ClimbScreen() {
  const router = useRouter();
  const { slug } = useGym();
  const params = useParams({ strict: false }) as { id?: string };
  const state = useClimbPage(params.id ?? '');
  const wall = state.kind === 'page' ? state.page : state.kind === 'offline' ? state.climb : null;
  const href = wall ? mapHref(wall.wallId, wall.gymSlug) : `/?gym=${slug}`;
  const back = () => (cameFromMap(router.state.location.state) ? router.history.back() : void router.navigate({ href, replace: true }));
  return <ClimbView id={params.id ?? ''} back={<BackButton back={back} />} />;
}
