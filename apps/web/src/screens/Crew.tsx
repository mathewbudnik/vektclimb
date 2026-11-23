import { Link } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { CREW_MAX_MEMBERS, REACTION_KINDS, type CrewFeedItem, type CrewMine, type ReactionKind } from '@vekt/shared';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { CREW_KEY, useCrew } from '../crew/useCrew';
import { ditherFill } from '../design/patterns';
import { Frame } from '../design/Frame';
import { ApiError, createCrew, joinCrew, leaveCrew, postReaction, useMe, useRefreshMe } from '../session';
import { Lede } from './Stage';

const COLUMNS = ['Climber', 'Held', 'Banked'] as const;
const EMPTY_ROWS = 5;

/** Plain text actions: underlined, no border, 44 px tall. */
const action = 'vekt-press inline-flex min-h-11 items-center self-start text-[16px] font-semibold underline underline-offset-4 disabled:no-underline disabled:opacity-40';
const quiet = 'text-[14px] text-fg-muted';
const num = 'vekt-mono tabular-nums';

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

/** An unfilled roster sheet: ruled columns, hatched slots where names will go. */
function RosterSheet() {
  return (
    <div role="img" aria-label="Empty crew roster" className="w-full max-w-[760px]">
      <div className="grid grid-cols-[1fr_72px_72px] border-y border-fg text-[13px] text-fg-muted lg:grid-cols-[1fr_120px_120px] lg:text-[14px]">
        {COLUMNS.map((c, i) => (
          <span key={c} className={`py-2 ${i > 0 ? 'border-l border-hair pl-3' : ''}`}>
            {c}
          </span>
        ))}
      </div>
      {Array.from({ length: EMPTY_ROWS }, (_, row) => (
        <div key={row} className="grid h-12 grid-cols-[1fr_72px_72px] border-b border-hair lg:h-16 lg:grid-cols-[1fr_120px_120px]">
          <svg className="h-full w-full" aria-hidden="true" preserveAspectRatio="none">
            <rect x="0" y="30%" width={`${78 - row * 11}%`} height="40%" fill={ditherFill('ink', 0.125)} />
          </svg>
          <span className="border-l border-hair" />
          <span className="border-l border-hair" />
        </div>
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
          className={action}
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
    <div role="alertdialog" aria-label="Leave crew" data-leave-confirm className="flex flex-col gap-1 border-t border-fg pt-3">
      <p className="text-[16px]">Leave this crew? The last one out closes it.</p>
      <div className="flex gap-6">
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
          className={action}
        >
          Leave crew
        </button>
        <button type="button" onClick={() => setAsking(false)} className={`${action} font-normal`}>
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
  if (i.targetType === 'banner') return `Won the ${i.label} banner on ${i.wall}`;
  return `Named the FA on ${i.wall}: ${i.label}`;
}

const KIND_LABEL: Record<ReactionKind, string> = { SEND: 'Send', BURL: 'Burl', CLEAN: 'Clean', RESPECT: 'Respect' };

function Reactions({ item }: { item: CrewFeedItem }) {
  const qc = useQueryClient();
  const [error, setError] = useState(false);
  async function toggle(kind: ReactionKind) {
    setError(false);
    const key = CREW_KEY;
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
    <div className="flex flex-col">
      <div role="group" aria-label={`React to ${item.who}`} className="-ml-2 flex flex-wrap">
        {REACTION_KINDS.map((k) => {
          const on = item.mine.includes(k);
          return (
            <button
              key={k}
              type="button"
              aria-pressed={on}
              data-reaction={k}
              onClick={() => void toggle(k)}
              className={`vekt-press inline-flex min-h-11 min-w-11 items-center gap-1.5 px-2 text-[15px] underline underline-offset-4 ${on ? 'font-semibold decoration-2' : 'text-fg-muted decoration-hair-strong'}`}
            >
              {KIND_LABEL[k]}
              {item.counts[k] > 0 && <span className={`${num} inline-block`}>{item.counts[k]}</span>}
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

function Roster({ crew }: { crew: CrewMine }) {
  const top = Math.max(1, ...crew.members.map((m) => m.held));
  return (
    <ul data-roster>
      {crew.members.map((m) => (
        <li key={m.userId} className="grid min-h-12 grid-cols-[1fr_auto] items-center gap-x-3 border-t border-hair py-1.5">
          <span className="truncate text-[20px] font-semibold lg:text-[24px]">
            {m.displayName}
            {m.you && <span className="ml-2 align-middle text-[14px] font-normal text-fg-muted">you</span>}
          </span>
          <span className={`${num} text-[16px]`}>{m.held}</span>
          <svg aria-hidden="true" className="col-span-2 mt-1 h-1.5 w-full" preserveAspectRatio="none">
            <rect width="100%" height="100%" fill="var(--hair)" />
            <rect width={`${(m.held / top) * 100}%`} height="100%" fill={m.held > 0 ? 'var(--vermilion)' : 'none'} />
          </svg>
        </li>
      ))}
      {Array.from({ length: Math.max(0, CREW_MAX_MEMBERS - crew.members.length) }, (_, i) => (
        <li key={`open-${i}`} aria-hidden="true" className={`${quiet} flex h-9 items-center border-t border-hair`}>
          Open seat
        </li>
      ))}
    </ul>
  );
}

function Joined({ crew }: { crew: CrewMine }) {
  return (
    <div className="grid gap-6 px-4 py-5 lg:grid-cols-12 lg:gap-x-8 lg:gap-y-6 lg:px-8 lg:py-8">
      <div className="flex flex-col gap-3 lg:col-span-4">
        <p className={quiet}>
          <span className={num}>{crew.members.length}</span> of <span className={num}>{CREW_MAX_MEMBERS}</span> members
        </p>
        <p data-crew-name className="text-[40px] leading-[1] font-bold tracking-[-0.02em] break-words lg:text-[64px]">
          {crew.name}
        </p>
        <div className="flex items-end gap-3">
          <span data-crew-score className={`${num} text-[104px] leading-[0.85] font-semibold tracking-[-0.04em] lg:text-[184px]`}>
            {crew.score}
          </span>
          <span className="pb-1 text-[15px] leading-[1.3] text-fg-muted">
            layers held
            <br />
            by your crew
          </span>
        </div>
        <Code code={crew.inviteCode} />
        <div className="pt-2">
          <Leave />
        </div>
      </div>

      <div className="flex flex-col gap-5 lg:col-span-8">
        <Section title="Roster" count={crew.members.length}>
          <Roster crew={crew} />
        </Section>
        <Section title="Walls your crew holds" count={crew.heldWalls.length}>
          {crew.heldWalls.length === 0 ? (
            <p className="text-[15px] leading-[1.4]">No layers held yet. Log sends to take a wall.</p>
          ) : (
            <ul data-held-walls className="grid gap-x-6 lg:grid-cols-2">
              {crew.heldWalls.map((h) => (
                <li key={`${h.wall}:${h.tier}`} className="flex min-h-11 items-center justify-between gap-3 border-t border-hair text-[16px]">
                  <span>
                    {h.wall}, {h.tier}
                  </span>
                  <span className="text-fg-muted">{h.by}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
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
  else if (crew.isError) body = <Retry onRetry={() => void crew.refetch()} />;
  else if (crew.isPending) body = <p className={`${quiet} p-4`} aria-busy="true">Loading your crew</p>;
  else if (crew.data === null) body = <NoCrew />;
  else body = <Joined crew={crew.data} />;

  return (
    <Frame title="CREW">
      <div className="absolute inset-0 overflow-y-auto">{body}</div>
    </Frame>
  );
}
