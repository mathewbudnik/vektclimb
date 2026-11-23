import { Link } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { CREW_MAX_MEMBERS, REACTION_KINDS, type CrewFeedItem, type CrewMine, type ReactionKind } from '@vekt/shared';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { CREW_KEY, useCrew } from '../crew/useCrew';
import { ditherFill } from '../design/patterns';
import { Frame } from '../design/Frame';
import { ApiError, createCrew, joinCrew, leaveCrew, postReaction, useMe, useRefreshMe } from '../session';
import { Lede, Stage } from './Stage';

const COLUMNS = ['CLIMBER', 'HELD', 'BANKED'] as const;
const EMPTY_ROWS = 5;

const button = 'vekt-press vekt-display inline-flex h-11 items-center self-start px-4 text-[15px] tracking-[0.04em]';
const label = 'vekt-mono text-[11px] tracking-[0.08em] text-fg-muted lg:text-[12px]';
const pad2 = (n: number) => String(n).padStart(2, '0');

const MESSAGES: Record<string, string> = {
  name_not_allowed: 'THAT NAME IS NOT ALLOWED // TRY ANOTHER',
  invalid: "NAME: 3–24 CHARACTERS // CODE: 6 CHARACTERS",
  invite_not_found: 'NO CREW HAS THAT CODE',
  crew_full: `THAT CREW IS FULL // ${CREW_MAX_MEMBERS} OF ${CREW_MAX_MEMBERS}`,
  already_in_crew: 'YOU ARE ALREADY IN A CREW',
  rate_limited: 'TOO MANY TRIES // WAIT AN HOUR',
};
const explain = (err: unknown) =>
  err instanceof ApiError ? (MESSAGES[err.code] ?? 'COULD NOT SAVE // TRY AGAIN') : 'SIGNAL LOST // TRY AGAIN';

/** An unfilled roster sheet: ruled columns, hatched slots where names will go. */
function RosterSheet() {
  return (
    <div role="img" aria-label="Empty crew roster" className="w-full max-w-[760px]">
      <div className="vekt-mono grid grid-cols-[1fr_72px_72px] border-y border-fg text-[11px] tracking-[0.08em] lg:grid-cols-[1fr_120px_120px] lg:text-[12px]">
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

function Error({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" data-crew-error className="vekt-mono flex items-center gap-2 text-[11px] tracking-[0.06em]">
      <span aria-hidden="true" className="inline-block size-2 shrink-0 bg-vermilion" />
      {children}
    </p>
  );
}

/** One field and its button, joined: the CREATE and JOIN forms. */
function Entry({ name, field, placeholder, action, max, mono, onSubmit, ready }: {
  name: string; field: string; placeholder: string; action: string; max: number; mono?: boolean;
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
    <form onSubmit={submit} aria-label={name} data-crew-form={name} className="flex flex-col gap-1.5">
      <label htmlFor={id} className={label}>
        {name}
      </label>
      <div className="flex">
        <input
          id={id}
          value={value}
          onChange={(e) => setValue(mono ? e.target.value.toUpperCase() : e.target.value)}
          maxLength={max}
          autoComplete="off"
          autoCapitalize={mono ? 'characters' : 'off'}
          spellCheck={false}
          placeholder={placeholder}
          aria-label={field}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-err` : undefined}
          className={`h-11 min-w-0 flex-1 rounded-none border border-r-0 border-fg bg-transparent px-3 text-fg placeholder:text-fg-muted ${mono ? 'vekt-mono text-[16px] tracking-[0.3em] uppercase' : 'vekt-mono text-[14px] tracking-[0.06em] uppercase'}`}
        />
        <button type="submit" disabled={busy || !ready(value.trim())} className="vekt-press vekt-display h-11 shrink-0 bg-fg px-4 text-[15px] tracking-[0.04em] text-bg disabled:opacity-40">
          {action}
        </button>
      </div>
      {error && <Error id={`${id}-err`}>{error}</Error>}
    </form>
  );
}

function NoCrew() {
  return (
    <Stage figure={<RosterSheet />} caption="ROSTER // 0 CLIMBERS">
      <Lede>Hold walls together. Start a crew and pass on its code, or join with one a crewmate gave you.</Lede>
      <div className="flex flex-col gap-4 pt-2 lg:max-w-[420px]">
        <Entry name="START A CREW" field="Crew name" placeholder="CREW NAME" action="CREATE" max={24} onSubmit={createCrew} ready={(v) => v.length >= 3} />
        <Entry name="JOIN WITH A CODE" field="Invite code" placeholder="••••••" action="JOIN" max={6} mono onSubmit={joinCrew} ready={(v) => v.length === 6} />
      </div>
    </Stage>
  );
}

function Code({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-1.5">
      <p className={label}>INVITE CODE</p>
      <div className="flex items-stretch">
        <span data-invite-code className="vekt-mono flex h-12 items-center border border-fg px-4 text-[24px] tracking-[0.32em] lg:text-[28px]">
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
          className="vekt-press vekt-display h-12 min-w-24 bg-fg px-4 text-[15px] tracking-[0.04em] text-bg"
        >
          {copied ? 'COPIED' : 'COPY'}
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
      <button type="button" onClick={() => setAsking(true)} className={`${button} border border-fg`}>
        LEAVE
      </button>
    );
  return (
    <div role="alertdialog" aria-label="Leave crew" data-leave-confirm className="flex flex-col gap-2 border-t border-fg pt-3">
      <p className="vekt-mono text-[12px] tracking-[0.06em]">LEAVE THIS CREW? THE LAST ONE OUT CLOSES IT.</p>
      <div className="flex gap-2">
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
          className={`${button} bg-vermilion text-ink disabled:opacity-50`}
        >
          LEAVE CREW
        </button>
        <button type="button" onClick={() => setAsking(false)} className={`${button} border border-fg`}>
          STAY
        </button>
      </div>
      {error && <Error id="leave-err">COULD NOT LEAVE // TRY AGAIN</Error>}
    </div>
  );
}

function ago(at: number, now = Date.now()) {
  const m = Math.max(0, Math.round((now - at) / 60_000));
  if (m < 60) return `${Math.max(1, m)}M`;
  if (m < 1440) return `${Math.round(m / 60)}H`;
  return `${Math.round(m / 1440)}D`;
}

function describe(i: CrewFeedItem): string {
  if (i.targetType === 'ascent') return `SENT ${i.label} // ${i.wall.toUpperCase()}`;
  if (i.targetType === 'banner') return `BANNER // ${i.label} // ${i.wall.toUpperCase()}`;
  return `FA // ${i.label.toUpperCase()} // ${i.wall.toUpperCase()}`;
}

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
  const total = REACTION_KINDS.reduce((s, k) => s + item.counts[k], 0);
  if (item.own)
    return <p className="vekt-mono text-[11px] tracking-[0.06em] text-fg-muted">{total > 0 ? REACTION_KINDS.filter((k) => item.counts[k] > 0).map((k) => `${k} ${item.counts[k]}`).join(' / ') : 'YOURS // NO REACTIONS YET'}</p>;
  return (
    <div className="flex flex-col gap-1">
      <div role="group" aria-label={`React to ${item.who}`} className="grid grid-cols-4 border border-hair-strong">
        {REACTION_KINDS.map((k, n) => {
          const on = item.mine.includes(k);
          return (
            <button
              key={k}
              type="button"
              aria-pressed={on}
              data-reaction={k}
              onClick={() => void toggle(k)}
              className={`vekt-press vekt-mono flex min-h-11 items-center justify-center gap-1.5 text-[11px] tracking-[0.06em] ${n > 0 ? 'border-l border-hair-strong' : ''} ${on ? 'bg-fg text-bg' : ''}`}
            >
              {k}
              {item.counts[k] > 0 && <span>{item.counts[k]}</span>}
            </button>
          );
        })}
      </div>
      {error && <Error id={`rx-${item.targetId}`}>COULD NOT REACT // TRY AGAIN</Error>}
    </div>
  );
}

function Section({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 border-t border-hair-strong pt-3">
      <h2 className={`${label} flex justify-between`}>
        <span>{title}</span>
        {count !== undefined && <span>{pad2(count)}</span>}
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
          <span className="vekt-display truncate text-[22px] lg:text-[28px]">
            {m.displayName}
            {m.you && <span className="vekt-mono ml-2 align-middle text-[11px] tracking-[0.08em] text-fg-muted">YOU</span>}
          </span>
          <span className="vekt-mono text-[14px] tracking-[0.06em]">{pad2(m.held)}</span>
          <svg aria-hidden="true" className="col-span-2 mt-1 h-1.5 w-full" preserveAspectRatio="none">
            <rect width="100%" height="100%" fill="var(--hair)" />
            <rect width={`${(m.held / top) * 100}%`} height="100%" fill={m.held > 0 ? 'var(--vermilion)' : 'none'} />
          </svg>
        </li>
      ))}
      {Array.from({ length: Math.max(0, CREW_MAX_MEMBERS - crew.members.length) }, (_, i) => (
        <li key={`open-${i}`} aria-hidden="true" className="vekt-mono flex h-9 items-center border-t border-hair text-[11px] tracking-[0.08em] text-fg-muted">
          OPEN SEAT
        </li>
      ))}
    </ul>
  );
}

function Joined({ crew }: { crew: CrewMine }) {
  return (
    <div className="grid gap-6 px-4 py-5 lg:grid-cols-12 lg:gap-x-8 lg:gap-y-6 lg:px-8 lg:py-8">
      <div className="flex flex-col gap-3 lg:col-span-4">
        <p className={label}>CREW // {crew.members.length} OF {CREW_MAX_MEMBERS}</p>
        <p data-crew-name className="vekt-display text-[44px] leading-[0.9] break-words lg:text-[72px]">
          {crew.name.toUpperCase()}
        </p>
        <div className="flex items-end gap-3">
          <span data-crew-score className="vekt-display text-[112px] leading-[0.78] tracking-[-0.03em] lg:text-[200px]">
            {pad2(crew.score)}
          </span>
          <span className="vekt-mono pb-1 text-[11px] leading-[1.5] tracking-[0.08em] lg:text-[13px]">
            LAYERS
            <br />
            <span className="text-fg-muted">HELD BY CREW</span>
          </span>
        </div>
        <Code code={crew.inviteCode} />
        <div className="pt-2">
          <Leave />
        </div>
      </div>

      <div className="flex flex-col gap-5 lg:col-span-8">
        <Section title="ROSTER" count={crew.members.length}>
          <Roster crew={crew} />
        </Section>
        <Section title="WALLS YOUR CREW HOLDS" count={crew.heldWalls.length}>
          {crew.heldWalls.length === 0 ? (
            <p className="text-[15px] leading-[1.4]">No layers held yet. Log sends to take a wall.</p>
          ) : (
            <ul data-held-walls className="grid gap-x-6 lg:grid-cols-2">
              {crew.heldWalls.map((h) => (
                <li key={`${h.wall}:${h.tier}`} className="vekt-mono flex min-h-9 items-center justify-between gap-3 border-t border-hair text-[12px] tracking-[0.06em]">
                  <span>
                    {h.wall.toUpperCase()} // {h.tier}
                  </span>
                  <span className="text-fg-muted">{h.by.toUpperCase()}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="RECENT" count={crew.feed.length}>
          {crew.feed.length === 0 ? (
            <p className="text-[15px] leading-[1.4]">Sends, banners and FA names from your crew show up here.</p>
          ) : (
            <ul data-feed className="grid gap-x-8 lg:grid-cols-2">
              {crew.feed.map((i) => (
                <li key={`${i.targetType}:${i.targetId}`} data-feed-item={i.targetId} className="flex flex-col gap-2 border-t border-hair py-3">
                  <p className="flex items-baseline justify-between gap-3">
                    <span className="vekt-display text-[22px]">{i.who}</span>
                    <span className="vekt-mono text-[11px] tracking-[0.06em] text-fg-muted">{ago(i.at)}</span>
                  </p>
                  <p className="vekt-mono text-[12px] tracking-[0.06em]">{describe(i)}</p>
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
    <div role="alert" data-retry className="flex flex-col items-start gap-4 px-4 py-6 lg:px-8 lg:py-10">
      <p className="vekt-display text-[40px] leading-[0.9] lg:text-[64px]">SIGNAL LOST</p>
      <p className={label}>CREW // COULD NOT LOAD // TRY AGAIN</p>
      <button type="button" onClick={onRetry} className={`${button} bg-fg text-bg`}>
        RETRY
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
  if (me.isPending) body = <p className={`${label} p-4`} aria-busy="true">READING CREW</p>;
  else if (me.isError) body = <Retry onRetry={() => void me.refetch()} />; // a server error is not a sign-out
  else if (!user)
    body = (
      <Stage figure={<RosterSheet />} caption="ROSTER // 0 CLIMBERS">
        <Lede>Sign in to start a crew or join one, then hold walls together.</Lede>
        <Link to="/onboarding" className={`${button} bg-fg text-bg`}>
          SIGN IN
        </Link>
      </Stage>
    );
  else if (!complete)
    body = (
      <div className="flex flex-col gap-4 px-4 py-6 lg:px-8">
        <Link to="/onboarding" className={`${button} bg-fg text-bg`}>
          FINISH PROFILE
        </Link>
      </div>
    );
  else if (user.crewId === null) body = <NoCrew />;
  else if (crew.isError) body = <Retry onRetry={() => void crew.refetch()} />;
  else if (crew.isPending) body = <p className={`${label} p-4`} aria-busy="true">READING CREW</p>;
  else if (crew.data === null) body = <NoCrew />;
  else body = <Joined crew={crew.data} />;

  return (
    <Frame title="CREW">
      <div className="absolute inset-0 overflow-y-auto">{body}</div>
    </Frame>
  );
}
