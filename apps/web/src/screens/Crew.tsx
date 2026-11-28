import { Link } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { CREW_MAX_MEMBERS, REACTION_KINDS, type CrewFeedItem, type CrewMine, type ReactionKind } from '@vekt/shared';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { heldSummary, openSeatsLine, wallCount, wallsHeldBy } from '../crew/copy';
import { CREW_KEY, GymNotFoundError, crewKey, useCrew } from '../crew/useCrew';
import { useGym } from '../gym/GymContext';
import { sentenceCase } from '../profile/copy';
import { Frame } from '../design/Frame';
import { InboxBell } from '../inbox/InboxBell';
import { PersonMenu } from '../safety/PersonMenu';
import { VektGlyph, type VektGlyphName } from '../design/icons';
import { CardCustomizer, PlayerCard } from '../design/PlayerCard';
import { findTitle, type StarterLoadout } from '../design/identityCatalog';
import { starterLoadoutFor, useLoadout } from '../design/useLoadout';
import { ApiError, createCrew, joinCrew, leaveCrew, postReaction, useMe, useRefreshMe } from '../session';
import { DivisionCrest } from '../stack/DivisionCrest';
import { Lede } from './Stage';

const EMPTY_ROWS = 5;

/** Plain text actions: underlined, no border, 44 px tall. */
const action = 'vekt-press inline-flex min-h-11 items-center self-start text-[16px] font-semibold underline underline-offset-4 disabled:no-underline disabled:opacity-40';
const quiet = 'text-[14px] text-fg-muted';
const num = 'tabular-nums';

const MESSAGES: Record<string, string> = {
  name_not_allowed: 'That name is not allowed. Try another.',
  invalid: 'A crew name is 3 to 24 characters and an invite code is 6.',
  invite_not_found: 'No crew has that code.',
  crew_full: `That crew is full, ${CREW_MAX_MEMBERS} of ${CREW_MAX_MEMBERS}.`,
  already_in_crew: 'You are already in a crew.',
  rate_limited: 'Too many tries. Wait an hour.',
};
const explain = (err: unknown) =>
  err instanceof ApiError ? (MESSAGES[err.code] ?? 'Could not save. Try again.') : 'No connection. Try again.';

/** An unfilled roster: plain ruled rows where names will go. */
function RosterSheet() {
  return (
    <div aria-hidden="true" className="w-full max-w-[760px]">
      {Array.from({ length: EMPTY_ROWS }, (_, row) => (
        <div key={row} className="h-12 border-t border-hair last:border-b lg:h-16" />
      ))}
    </div>
  );
}

/** Drawing above copy on phones, copy left and drawing right from `lg`. */
function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-full grid-rows-[1fr_auto] gap-6 px-4 py-6 lg:grid-cols-12 lg:grid-rows-1 lg:gap-8 lg:px-8 lg:py-10">
      <figure className="flex min-h-0 flex-col justify-center lg:order-2 lg:col-span-8 lg:col-start-5">
        <RosterSheet />
        <figcaption className={`${quiet} mt-3`}>No climbers yet</figcaption>
      </figure>
      <div className="flex flex-col justify-end gap-3 border-t border-hair pt-4 lg:order-1 lg:col-span-4 lg:border-t-0 lg:pt-0">{children}</div>
    </div>
  );
}

function Error({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" data-crew-error className="text-[15px] font-medium">
      {children}
    </p>
  );
}

/** One field and its action: the start and join forms. */
function Entry({ name, field, placeholder, action: verb, max, code, onSubmit, ready }: {
  name: string; field: string; placeholder: string; action: string; max: number; code?: boolean;
  onSubmit: (value: string) => Promise<unknown>; ready: (v: string) => boolean;
}) {
  const qc = useQueryClient();
  const refreshMe = useRefreshMe();
  const id = useId();
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSubmit(value.trim());
      await Promise.all([qc.invalidateQueries({ queryKey: CREW_KEY }), refreshMe()]);
    } catch (err) {
      setError(explain(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} aria-label={name} data-crew-form={name} className="flex flex-col gap-1">
      <h2 className="text-[17px] font-semibold">{name}</h2>
      <div className="flex items-center gap-4">
        <input
          id={id}
          value={value}
          onChange={(e) => setValue(code ? e.target.value.toUpperCase() : e.target.value)}
          maxLength={max}
          autoComplete="off"
          autoCapitalize={code ? 'characters' : 'off'}
          spellCheck={false}
          placeholder={placeholder}
          aria-label={field}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-err` : undefined}
          className={`h-11 min-w-0 flex-1 rounded-none border-0 border-b border-fg bg-transparent px-0 text-[17px] text-fg placeholder:text-fg-muted ${code ? 'tracking-[0.2em] uppercase placeholder:tracking-normal placeholder:normal-case' : ''}`}
        />
        <button type="submit" disabled={busy || !ready(value.trim())} className={action}>
          {verb}
        </button>
      </div>
      {error && <Error id={`${id}-err`}>{error}</Error>}
    </form>
  );
}

function NoCrew() {
  return (
    <Empty>
      <Lede>Hold walls together. Start a crew and pass on its code, or join with one a crewmate gave you.</Lede>
      <div className="flex flex-col gap-4 pt-2 lg:max-w-[420px]">
        <Entry name="Start a crew" field="Crew name" placeholder="Crew name" action="Create" max={24} onSubmit={createCrew} ready={(v) => v.length >= 3} />
        <Entry name="Join with a code" field="Invite code" placeholder="6-character code" action="Join" max={6} code onSubmit={joinCrew} ready={(v) => v.length === 6} />
      </div>
    </Empty>
  );
}

function Code({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col">
      <p className={quiet}>Invite code</p>
      <div className="flex items-center gap-5">
        <span data-invite-code className="text-[32px] leading-[1.2] font-semibold tracking-[0.18em] lg:text-[40px]">
          {code}
        </span>
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(code);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            } catch {
              /* clipboard can be blocked; the code is on screen */
            }
          }}
          className="vekt-press inline-flex min-h-11 items-center text-[15px] font-semibold underline underline-offset-4"
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
    </div>
  );
}

function Leave() {
  const qc = useQueryClient();
  const refreshMe = useRefreshMe();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  if (!asking)
    return (
      <button type="button" onClick={() => setAsking(true)} className={action}>
        Leave
      </button>
    );
  return (
    <div role="alertdialog" aria-label="Leave crew" data-leave-confirm className="flex flex-col gap-2 border-t border-fg pt-3">
      <p className="text-[16px]">Leave this crew? The last one out closes it.</p>
      <div className="flex gap-5">
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError(false);
            try {
              await leaveCrew();
              await Promise.all([qc.invalidateQueries({ queryKey: CREW_KEY }), refreshMe()]);
            } catch {
              setError(true);
              setBusy(false);
            }
          }}
          className={`${action} text-ink-vermilion-text`}
        >
          Leave crew
        </button>
        <button type="button" onClick={() => setAsking(false)} className={action}>
          Stay
        </button>
      </div>
      {error && <Error id="leave-err">Could not leave. Try again.</Error>}
    </div>
  );
}

function ago(at: number, now = Date.now()) {
  const m = Math.max(0, Math.round((now - at) / 60_000));
  if (m < 60) return `${Math.max(1, m)}m ago`;
  if (m < 1440) return `${Math.round(m / 60)}h ago`;
  return `${Math.round(m / 1440)}d ago`;
}

function describe(i: CrewFeedItem): string {
  if (i.targetType === 'ascent') return `Sent ${i.label} on ${i.wall}`;
  if (i.targetType === 'banner') return `Won the ${sentenceCase(i.label)} banner on ${i.wall}`;
  return `Named the FA on ${i.wall}: ${i.label}`;
}

const KIND_LABEL: Record<ReactionKind, string> = { SEND: 'Send', BURL: 'Burl', CLEAN: 'Clean', RESPECT: 'Respect' };
const KIND_GLYPH: Record<ReactionKind, VektGlyphName> = {
  SEND: 'send',
  BURL: 'attack',
  CLEAN: 'clean',
  RESPECT: 'respect',
};

function Reactions({ item }: { item: CrewFeedItem }) {
  const qc = useQueryClient();
  const { slug } = useGym();
  const [error, setError] = useState(false);
  async function toggle(kind: ReactionKind) {
    setError(false);
    const key = crewKey(slug);
    const before = qc.getQueryData<CrewMine | null>(key);
    // Tap feedback first: flip it locally, then let the server have the last word.
    qc.setQueryData<CrewMine | null>(key, (c) =>
      c && {
        ...c,
        feed: c.feed.map((f) => {
          if (f.targetId !== item.targetId || f.targetType !== item.targetType) return f;
          const on = f.mine.includes(kind);
          return { ...f, mine: on ? f.mine.filter((k) => k !== kind) : [...f.mine, kind], counts: { ...f.counts, [kind]: f.counts[kind] + (on ? -1 : 1) } };
        }),
      },
    );
    try {
      await postReaction(item.targetType, item.targetId, kind);
    } catch {
      qc.setQueryData(key, before);
      setError(true);
    }
    void qc.invalidateQueries({ queryKey: key });
  }
  const given = REACTION_KINDS.filter((k) => item.counts[k] > 0);
  if (item.own)
    return (
      <p className={quiet}>
        {given.length > 0
          ? given.map((k, n) => (
              <span key={k}>
                {n > 0 && ', '}
                {KIND_LABEL[k]} <span className={num}>{item.counts[k]}</span>
              </span>
            ))
          : 'Yours. No reactions yet.'}
      </p>
    );
  return (
    <div className="mt-1 flex flex-col">
      <div role="group" aria-label={`React to ${item.who}`} className="flex flex-wrap items-center gap-0.5">
        {REACTION_KINDS.map((k) => {
          const on = item.mine.includes(k);
          return (
            <button
              key={k}
              type="button"
              aria-pressed={on}
              data-reaction={k}
              onClick={() => void toggle(k)}
              className={`vekt-press inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-[13px] transition-colors ${
                on ? 'bg-indigo/10 font-bold text-indigo' : 'font-medium text-fg-muted hover:bg-fg/5 hover:text-fg'
              }`}
            >
              <VektGlyph name={KIND_GLYPH[k]} size={14} />
              <span>{KIND_LABEL[k]}</span>
              {item.counts[k] > 0 && <span className={`${num} inline-block font-bold`}>{item.counts[k]}</span>}
            </button>
          );
        })}
      </div>
      {error && <Error id={`rx-${item.targetId}`}>Could not react. Try again.</Error>}
    </div>
  );
}

function Section({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 border-t border-hair-strong pt-3">
      <h2 className="flex items-baseline justify-between text-[17px] font-semibold">
        <span>{title}</span>
        {count !== undefined && <span className={`${num} text-[14px] font-normal text-fg-muted`}>{count}</span>}
      </h2>
      {children}
    </section>
  );
}

function Roster({ crew, myLoadout }: { crew: CrewMine; myLoadout: StarterLoadout }) {
  const open = openSeatsLine(Math.max(0, CREW_MAX_MEMBERS - crew.members.length));
  return (
    <>
      <ul data-roster>
        {crew.members.map((m) => {
          const walls = wallsHeldBy(crew.heldWalls, m.userId);
          const crestFloor = m.maxFloor ?? m.floor;
          const card = m.you ? myLoadout : starterLoadoutFor(m.displayName);
          return (
          <li key={m.userId} className="flex min-h-12 items-center justify-between gap-3 border-t border-hair py-1.5">
            <span className="flex min-w-0 items-center gap-2.5 text-[20px] font-semibold lg:text-[24px]">
              {crestFloor != null && <DivisionCrest floor={crestFloor} size={28} animated={false} />}
              <VektGlyph name={card.emblemId} size={18} />
              <span className="truncate">{m.displayName}</span>
              <span className="hidden text-[13px] font-medium text-fg-muted sm:inline">
                {findTitle(card.titleId).label}
              </span>
              {m.you ? <span className="align-middle text-[14px] font-normal text-fg-muted">you</span> : <PersonMenu userId={m.userId} name={m.displayName} className="-my-2 -ml-2" />}
            </span>
            <span className={`${num} shrink-0 text-[16px] ${walls > 0 ? 'text-cobalt' : 'text-fg-muted'}`}>{wallCount(walls)}</span>
          </li>
          );
        })}
      </ul>
      {open && <p className={`${quiet} border-t border-hair pt-2`}>{open}</p>}
    </>
  );
}

type ClubTab = 'overview' | 'roster' | 'walls' | 'activity';

const QUEST_GOAL = 6;

function CrewQuest({ walls, tiers }: { walls: number; tiers: number }) {
  const done = Math.min(walls, QUEST_GOAL);
  const pct = Math.round((done / QUEST_GOAL) * 100);
  const complete = walls >= QUEST_GOAL;
  return (
    <section
      data-crew-quest
      className="flex flex-col gap-2.5 rounded-2xl border border-[#7C3AED]/45 bg-[#14072B] p-4 text-[#F5F4FA]"
    >
      <div className="flex items-center justify-between gap-2 text-[13px] font-bold">
        <span className="inline-flex items-center gap-1.5">
          <VektGlyph name="lead" size={18} surface="aubergine" />
          Weekly crew quest
        </span>
        <span className={`${num} ${complete ? 'text-[#00E088]' : 'text-white/80'}`}>
          {done} / {QUEST_GOAL} walls
        </span>
      </div>
      <p className="text-[14px] leading-snug text-white/85">
        {complete
          ? `Quest active: holding ${walls} walls across ${tiers} ${tiers === 1 ? 'tier' : 'tiers'} this week.`
          : `Hold ${QUEST_GOAL} gym walls together before Sunday reset.`}
      </p>
      <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
        <div
          className="h-full rounded-full transition-[width] duration-300"
          style={{ width: `${pct}%`, background: complete ? '#00E088' : '#74F4FF' }}
        />
      </div>
    </section>
  );
}

function Joined({ crew }: { crew: CrewMine }) {
  const { info } = useGym();
  const [tab, setTab] = useState<ClubTab>('overview');
  const [editingCard, setEditingCard] = useState(false);
  const [loadout, updateLoadout] = useLoadout();
  const youName = crew.members.find((m) => m.you)?.displayName ?? 'You';
  const held = heldSummary(crew.heldWalls);
  const initials = crew.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  const showRoster = tab === 'overview' || tab === 'roster';
  const showWalls = tab === 'overview' || tab === 'walls';
  const showActivity = tab === 'overview' || tab === 'activity';

  return (
    <div className="grid gap-6 px-4 py-5 lg:grid-cols-12 lg:gap-x-8 lg:gap-y-6 lg:px-8 lg:py-8">
      <div className="flex flex-col gap-4 lg:col-span-4">
        <div className="flex items-start gap-3.5">
          <div
            aria-hidden="true"
            className="relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl border border-indigo/50 bg-[#171326] text-[15px] font-black tracking-tight text-[#F4F3EE] shadow-xs"
          >
            <svg viewBox="0 0 48 48" className="absolute inset-0 size-full">
              <polygon points="0,0 48,0 20,48 0,48" fill="#6F00FF" fillOpacity="0.48" />
              <polygon points="30,0 48,0 48,18" fill="#E5D849" />
            </svg>
            <span className="relative z-10">{initials || 'CR'}</span>
          </div>
          <div className="min-w-0">
            <p className="text-[28px] leading-[1.1] font-bold tracking-[-0.01em] break-words lg:text-[40px]">
              <span data-crew-name>{crew.name}</span>{' '}
              {held.walls === 0 ? (
                'holds no walls yet.'
              ) : (
                <>
                  holds{' '}
                  <span data-crew-score className={`${num} text-cobalt`}>
                    {held.walls}
                  </span>{' '}
                  {held.walls === 1 ? 'wall' : 'walls'} across{' '}
                  <span className={`${num} text-cobalt`}>{held.tiers}</span> {held.tiers === 1 ? 'tier' : 'tiers'}.
                </>
              )}
            </p>
          </div>
        </div>
        <CrewQuest walls={held.walls} tiers={held.tiers} />
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between text-[13px]">
            <span className="font-semibold text-fg-muted">Your card</span>
            <button
              type="button"
              data-customize-card
              aria-expanded={editingCard}
              onClick={() => setEditingCard((v) => !v)}
              className="vekt-press inline-flex min-h-8 items-center font-semibold underline underline-offset-4"
            >
              {editingCard ? 'Close' : 'Customize'}
            </button>
          </div>
          <PlayerCard name={youName} loadout={loadout} />
          {editingCard && (
            <CardCustomizer
              loadout={loadout}
              onChange={updateLoadout}
              onClose={() => setEditingCard(false)}
            />
          )}
        </div>
        <Code code={crew.inviteCode} />
        <div className="pt-1">
          <Leave />
        </div>
      </div>

      <div className="flex flex-col gap-5 lg:col-span-8">
        <nav aria-label="Crew views" className="flex gap-5 overflow-x-auto border-b border-hair">
          {(
            [
              ['overview', 'Overview'],
              ['roster', `Roster (${crew.members.length})`],
              ['walls', `Walls (${crew.heldWalls.length})`],
              ['activity', `Activity (${crew.feed.length})`],
            ] as const
          ).map(([id, label]) => {
            const on = tab === id;
            return (
              <button
                key={id}
                type="button"
                aria-current={on ? 'page' : undefined}
                onClick={() => setTab(id)}
                className={`vekt-press min-h-11 shrink-0 border-b-2 pb-2 text-[14px] whitespace-nowrap ${
                  on ? 'border-indigo font-bold text-indigo' : 'border-transparent font-medium text-fg-muted hover:text-fg'
                }`}
              >
                {label}
              </button>
            );
          })}
        </nav>

        {showRoster && (
          <Section title="Roster" count={crew.members.length}>
            <Roster crew={crew} myLoadout={loadout} />
          </Section>
        )}
        {showWalls && (
          <Section title={`Walls your crew holds at ${info.name}`}>
            {crew.heldWalls.length === 0 ? (
              <p className="text-[15px] leading-[1.4]">No walls held yet. Log sends to take a wall.</p>
            ) : (
              <ul data-held-walls className="grid gap-x-6 lg:grid-cols-2">
                {crew.heldWalls.map((h) => (
                  <li key={`${h.wall}:${h.tier}`} className="flex min-h-11 items-center justify-between gap-3 border-t border-hair text-[16px]">
                    <span>
                      {h.wall}, {sentenceCase(h.tier)}
                    </span>
                    <span className="text-fg-muted">{h.by}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        )}
        {showActivity && (
          <Section title="Recent" count={crew.feed.length}>
            {crew.feed.length === 0 ? (
              <p className="text-[15px] leading-[1.4]">Sends, banners and FA names from your crew show up here.</p>
            ) : (
              <ul data-feed className="grid gap-x-8 lg:grid-cols-2">
                {crew.feed.map((i) => (
                  <li key={`${i.targetType}:${i.targetId}`} data-feed-item={i.targetId} className="flex flex-col border-t border-hair py-3">
                    <p className="flex items-baseline justify-between gap-3">
                      <span className="text-[20px] font-semibold">{i.who}</span>
                      <span className={quiet}>{ago(i.at)}</span>
                    </p>
                    <p className="text-[16px]">{describe(i)}</p>
                    <Reactions item={i} />
                  </li>
                ))}
              </ul>
            )}
          </Section>
        )}
      </div>
    </div>
  );
}

function Retry({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" data-retry className="flex flex-col items-start gap-2 px-4 py-6 lg:px-8 lg:py-10">
      <p className="text-[28px] leading-[1.1] font-bold lg:text-[44px]">Could not load your crew.</p>
      <button type="button" onClick={onRetry} className={action}>
        Try again
      </button>
    </div>
  );
}

export function CrewScreen() {
  const me = useMe();
  const user = me.data ?? undefined;
  const complete = user?.profileComplete === true;
  const crew = useCrew(complete && user?.crewId != null);

  let body: ReactNode;
  if (me.isPending) body = <p className={`${quiet} p-4`} aria-busy="true">Loading your crew</p>;
  else if (me.isError) body = <Retry onRetry={() => void me.refetch()} />; // a server error is not a sign-out
  else if (!user)
    body = (
      <Empty>
        <Lede>Sign in to start a crew or join one, then hold walls together.</Lede>
        <Link to="/onboarding" className={action}>
          Sign in
        </Link>
      </Empty>
    );
  else if (!complete)
    body = (
      <div className="flex flex-col gap-4 px-4 py-6 lg:px-8">
        <Link to="/onboarding" className={action}>
          Finish profile
        </Link>
      </div>
    );
  else if (user.crewId === null) body = <NoCrew />;
  else if (crew.error instanceof GymNotFoundError)
    body = (
      <p data-gym-missing className="max-w-[34ch] p-4 text-[15px] leading-[1.4]">
        We don’t have this gym’s walls yet.
      </p>
    );
  else if (crew.isError) body = <Retry onRetry={() => void crew.refetch()} />;
  else if (crew.isPending) body = <p className={`${quiet} p-4`} aria-busy="true">Loading your crew</p>;
  else if (crew.data === null) body = <NoCrew />;
  else body = <Joined crew={crew.data} />;

  return (
    <Frame title="Crew" action={<InboxBell />}>
      <div className="absolute inset-0 overflow-y-auto">{body}</div>
    </Frame>
  );
}
