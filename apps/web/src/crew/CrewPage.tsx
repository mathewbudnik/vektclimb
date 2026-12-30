// The crew in the You sheet (the territory game, owner's looks of 2026-12-30): its row on You, its page with the month's goal as one
// flat bar and a row per climber, the page that picks the next goal, and how to start or join one, from an invite link or by hand.
import { CREW_MAX_MEMBERS, CREW_PACES, crewGoal, inkHex, type CrewMonth, type CrewPace } from '@vekt/shared';
import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { ask } from '../design/confirm';
import { fieldInput } from '../design/field';
import { BottomAction } from '../design/foot';
import { haptic, haptics } from '../design/haptics';
import { RemixIcon } from '../design/remixIcons';
import { rowLight, SheetRow, SheetRows } from '../design/sheetKit';
import { ApiError, createCrew, joinCrew, leaveCrew, post, useMe } from '../session';
import { FillButton, GroupNote, PageText } from '../settings/rows';
import { PageHeader, Quiet, Retry, SignInPrompt } from '../you/sheetParts';
import { climbedText, climbersText, CREW_SEES, crewError, daysText, goalLine, goalSentence, leaveQuestion, monthWord, placesLeft } from './copy';
import { currentCrewInviteUrl, useCrewInvite, useCrewMonth, useRefreshCrew } from './useCrewMonth';

const explain = (e: unknown) => crewError(e instanceof ApiError ? e.code : null);
/** The join went through and only its answer was lost: the page must show the crew. */
const inAlready = (e: unknown) => e instanceof ApiError && e.code === 'already_in_crew';

export function CrewRow({ onTap }: { onTap?: () => void }) {
  const me = useMe();
  const { data } = useCrewMonth();
  const name = data && <span className="block max-w-[170px] truncate">{data.name}</span>;
  return <SheetRow title="Crew" value={me.data && me.data.crewId === null ? 'Start one' : name} data="you-crew" attrs={{ 'data-you-row': 'crew' }} onTap={onTap} />;
}

export function CrewHead({ goal, onBack, onClose }: { goal: boolean; onBack: () => void; onClose: () => void }) {
  const { data } = useCrewMonth();
  const title = goal ? (data ? `${monthWord(data.next.month)} goal` : 'Goal') : (data?.name ?? 'Crew');
  return <PageHeader title={title} onBack={onBack} backLabel={goal ? 'Back to your crew' : 'Back to your profile'} onClose={onClose} />;
}

/** `code`: an invite link was opened. */
export function CrewPage({ code, onGoal, onPerson, onLeft }: { code?: string; onGoal: () => void; onPerson: (userId: string) => void; onLeft: () => void }) {
  const me = useMe();
  // The crew just left stays drawn until the page is gone, so the forms never flash.
  const [left, setLeft] = useState<string | null>(null);
  const month = useCrewMonth(left);
  if (me.isPending) return <Quiet busy>Loading.</Quiet>;
  if (me.isError && !me.data) return <Retry name="me" what="Couldn't load your profile." onRetry={() => void me.refetch()} />;
  if (!me.data) return <SignInPrompt text={code ? 'Sign in to join this crew.' : 'Sign in to see your crew.'} cta="Sign in" />;
  if (me.data.profileComplete !== true) return <SignInPrompt text={`Finish your profile to ${code ? 'join this crew' : 'see your crew'}.`} cta="Finish profile" />;
  if (month.none || (left === null && me.data.crewId === null)) return code ? <Invited code={code} /> : <NoCrew />;
  if (month.data)
    return (
      <Crew
        crew={month.data}
        onGoal={onGoal}
        onPerson={onPerson}
        onLeft={(id) => {
          setLeft(id);
          onLeft();
        }}
      />
    );
  if (month.isError) return <Retry name="crew" what="Couldn't load your crew." onRetry={() => void month.refetch()} />;
  return <Quiet busy>Loading.</Quiet>;
}

// ----- in a crew -----

function Crew({ crew, onGoal, onPerson, onLeft }: { crew: CrewMonth; onGoal: () => void; onPerson: (userId: string) => void; onLeft: (id: string) => void }) {
  const refresh = useRefreshCrew();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const climbed = crew.members.filter((m) => m.days > 0);
  const listed = climbed.length > 0 ? climbed : crew.members;
  const open = CREW_MAX_MEMBERS - crew.size;
  const leave = async () => {
    if (busy || !(await ask(leaveQuestion(crew), { yes: 'Leave', no: 'Stay', destructive: true, name: 'leave-crew' }))) return;
    setBusy(true);
    setFailed(false);
    try {
      await leaveCrew();
    } catch (e) {
      // An answer lost on the way: they have left already.
      if (!(e instanceof ApiError && e.code === 'not_in_crew')) {
        setFailed(true);
        setBusy(false);
        return;
      }
    }
    onLeft(crew.id);
    void refresh();
  };
  return (
    <div data-crew-page={crew.id}>
      <SheetRows>
        <Together crew={crew} members={listed} />
        {listed.map((m) => (
          <Member key={m.userId} member={m} today={crew.today} onPerson={onPerson} />
        ))}
      </SheetRows>
      {(open > 0 || crew.size > 1) && (
        <SheetRows>
          {open > 0 && <InviteRow name={crew.name} code={crew.inviteCode} open={open} />}
          {/* A goal for one climber is not a crew's: the row comes with the second. */}
          {crew.size > 1 && <SheetRow title={`${monthWord(crew.next.month)} goal`} value={crew.next.goal === null ? 'Choose' : daysText(crew.next.goal)} data="crew-goal" onTap={onGoal} />}
        </SheetRows>
      )}
      <SheetRows>
        <SheetRow title="Leave crew" chevron={false} data="crew-leave" onTap={() => void leave()} />
      </SheetRows>
      {failed && <GroupNote alert>Could not leave. Try again.</GroupNote>}
    </div>
  );
}

/** The month's one block: what the crew climbs toward, and a bar with a part per climber. The rows under it say the same in words. */
function Together({ crew, members }: { crew: CrewMonth; members: CrewMonth['members'] }) {
  const { goal } = crew;
  const total = members.reduce((n, m) => n + m.days, 0);
  const rest = goal === null || crew.reachedOn ? 0 : Math.max(0, goal - total);
  const line = goalLine(crew);
  return (
    <div data-crew-goal className="px-4 py-4">
      <p className="flex items-baseline justify-between gap-2">
        <span className="text-[16px] leading-[22px] font-semibold min-[360px]:text-[17px]">{goal === null ? monthWord(crew.month) : `Climb ${goal} days together`}</span>
        <span className="shrink-0 text-[15px] text-fg-muted tabular-nums">{goal === null ? daysText(total) : `${total} of ${goal}`}</span>
      </p>
      {total + rest > 0 && (
        <div aria-hidden data-crew-bar className="mt-3 flex h-[22px] gap-[1.5px] overflow-hidden rounded-[5px]">
          {members.map((m) => m.days > 0 && <span key={m.userId} data-part={m.days} style={{ flex: m.days, background: inkHex(m.ink) }} />)}
          {rest > 0 && (
            // Too narrow for its words, the block wraps them onto a second line, which is cut off.
            <span data-rest={rest} className="flex flex-wrap justify-center overflow-hidden bg-white/10 before:h-[22px] before:w-1" style={{ flex: rest }}>
              <span className="text-[12px] leading-[22px] font-medium whitespace-nowrap">{rest} left</span>
            </span>
          )}
        </div>
      )}
      {line && <p className="mt-2.5 text-[13px] leading-[18px] text-fg-muted">{line}</p>}
    </div>
  );
}

const MEMBER_ROW = 'flex min-h-[60px] w-full items-center gap-3 px-4 py-2 text-left';

function Member({ member: m, today, onPerson }: { member: CrewMonth['members'][number]; today: string; onPerson: (userId: string) => void }) {
  const name = m.you ? 'You' : m.displayName;
  const sub = climbedText(m.lastDay, today);
  const inside = (
    <>
      {/* The kit's 36 px avatar in the climber's color on the map. */}
      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full text-[14px] font-semibold text-[#121214]" style={{ background: inkHex(m.ink) }}>
        {name.trim().charAt(0).toUpperCase()}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] leading-5 font-medium">{name}</span>
        {sub && <span className="block text-[13px] leading-[17px] font-normal text-fg-muted">{sub}</span>}
      </span>
      {m.days > 0 && <span className="shrink-0 text-[15px] font-normal text-fg-muted tabular-nums">{daysText(m.days)}</span>}
    </>
  );
  if (m.you) return <div data-crew-member={m.userId} className={MEMBER_ROW}>{inside}</div>;
  return (
    <button type="button" data-crew-member={m.userId} onClick={() => onPerson(m.userId)} {...rowLight} className={`vekt-glass-row cursor-pointer active:bg-white/[0.05] ${MEMBER_ROW}`}>
      {inside}
    </button>
  );
}

/** Sends the link with the phone's share sheet, else copies it. */
function InviteRow({ name, code, open }: { name: string; code: string; open: number }) {
  const [copied, setCopied] = useState(false);
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);
  const invite = async () => {
    haptics.selectionChanged();
    const url = currentCrewInviteUrl(code);
    // A rejected share is the sheet being dismissed.
    if (navigator.share) return void navigator.share({ text: `Join ${name} on VEKT`, url }).catch(() => {});
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setBlocked(true); // the clipboard can be blocked; the code still works by hand
    }
  };
  return (
    <SheetRow
      title="Invite"
      value={<span aria-live="polite">{copied ? 'Link copied' : blocked ? `Code ${code}` : placesLeft(open)}</span>}
      chevron={false}
      data="crew-invite"
      leading={
        <span aria-hidden className="grid size-9 place-items-center rounded-full border border-dashed border-fg-muted text-fg-muted">
          <RemixIcon name="add" className="size-5" />
        </span>
      }
      onTap={() => void invite()}
    />
  );
}

// ----- the next goal -----

const PACE: Record<CrewPace, string> = { 1: 'Once a week', 2: 'Twice a week', 3: '3 times a week' };

export function CrewGoalPage({ onDone }: { onDone: () => void }) {
  const { data: crew, none, isError, refetch } = useCrewMonth();
  const refresh = useRefreshCrew();
  const [picked, setPicked] = useState<CrewPace | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!crew) return isError || none ? <Retry name="crew" what="Couldn't load your crew." onRetry={() => void refetch()} /> : <Quiet busy>Loading.</Quiet>;
  const pace = picked ?? crew.next.pace ?? 2;
  const set = async () => {
    haptic('commit');
    setBusy(true);
    setError(null);
    try {
      await post('/api/crews/goal', { month: crew.next.month, pace });
      await refresh();
      onDone();
    } catch (e) {
      setError(explain(e));
      if (e instanceof ApiError) void refresh(); // show the month that can be picked now
      setBusy(false);
    }
  };
  return (
    <div data-crew-goal-page={crew.next.month}>
      <PageText muted>{goalSentence(crew.next.month, crew.today)}</PageText>
      <SheetRows>
        {CREW_PACES.map((p) => (
          <SheetRow
            key={p}
            title={PACE[p]}
            value={daysText(crewGoal(crew.size, p))}
            checked={p === pace}
            data={`pace-${p}`}
            onTap={() => {
              haptics.selectionChanged();
              setPicked(p);
            }}
          />
        ))}
      </SheetRows>
      {error && <GroupNote alert>{error}</GroupNote>}
      <BottomAction>
        <FillButton name="set-goal" disabled={busy} onTap={() => void set()} className="w-full">
          Set goal
        </FillButton>
      </BottomAction>
    </div>
  );
}

// ----- no crew yet -----

/** One field and its button. The answer shows as the crew's own page, once the climber is known to be in it. */
function Entry({ title, field, placeholder, action, max, code = false, onSubmit, ready }: { title: string; field: string; placeholder: string; action: string; max: number; code?: boolean; onSubmit: (value: string) => Promise<unknown>; ready: (value: string) => boolean }) {
  const refresh = useRefreshCrew();
  const id = useId();
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    haptic('commit');
    setBusy(true);
    setError(null);
    try {
      // The iPhone keyboard types a curly apostrophe; the server takes the straight one.
      await onSubmit(value.trim().replaceAll('\u2019', "'"));
      await refresh();
    } catch (err) {
      setError(explain(err));
      if (inAlready(err)) void refresh();
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={(e) => void submit(e)} aria-label={title} data-crew-form={code ? 'join' : 'start'} className="px-5 pt-7">
      <h3 className="text-[17px] font-semibold">{title}</h3>
      <div className="mt-3 flex gap-2">
        <input
          value={value}
          onChange={(e) => setValue(code ? e.target.value.toUpperCase() : e.target.value)}
          maxLength={max}
          autoComplete="off"
          autoCapitalize={code ? 'characters' : 'words'}
          spellCheck={false}
          placeholder={placeholder}
          aria-label={field}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? id : undefined}
          className={`${fieldInput} min-w-0 flex-1`}
        />
        <FillButton type="submit" name={code ? 'join-code' : 'create-crew'} plain={code} disabled={busy || !ready(value.trim())} className="shrink-0">
          {action}
        </FillButton>
      </div>
      {error && (
        <p id={id} role="alert" className="mt-2 text-[13px] font-medium">
          {error}
        </p>
      )}
    </form>
  );
}

/** `note`: why an invite link leads here. */
function NoCrew({ note }: { note?: ReactNode }) {
  return (
    <div data-crew-none>
      {note}
      <PageText>A crew adds up its days with a send toward one goal a month.</PageText>
      <PageText muted>{CREW_SEES}</PageText>
      <Entry title="Start a crew" field="Crew name" placeholder="Crew name" action="Create" max={24} onSubmit={createCrew} ready={(v) => v.length >= 3} />
      <Entry title="Join with a code" field="Invite code" placeholder="6 characters" action="Join" max={6} code onSubmit={joinCrew} ready={(v) => v.length === 6} />
    </div>
  );
}

/** From an invite link: the crew it leads to, or in words why it cannot be joined, over the plain forms. */
function Invited({ code }: { code: string }) {
  const q = useCrewInvite(code);
  const refresh = useRefreshCrew();
  const [other, setOther] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (other) return <NoCrew />;
  if (q.isPending) return <Quiet busy>Loading.</Quiet>;
  const invite = q.data;
  if (!invite) {
    const status = q.error instanceof ApiError ? q.error.status : 0;
    const why = status === 404 ? 'invite_not_found' : status === 429 ? 'rate_limited' : null;
    return <NoCrew note={why ? <PageText>{crewError(why)}</PageText> : <Retry name="crew-invite" what="Couldn't load the invite." onRetry={() => void q.refetch()} />} />;
  }
  if (invite.full) return <NoCrew note={<PageText>{`${invite.name} is full, ${CREW_MAX_MEMBERS} of ${CREW_MAX_MEMBERS}.`}</PageText>} />;
  const join = async () => {
    haptic('commit');
    setBusy(true);
    setError(null);
    try {
      await joinCrew(code);
      await refresh();
    } catch (e) {
      setError(explain(e));
      if (inAlready(e)) void refresh();
    } finally {
      setBusy(false);
    }
  };
  return (
    <div data-crew-invite={code}>
      <h3 className="type-title mx-5 mt-4 break-words">Join {invite.name}?</h3>
      <p className="mx-5 mt-1 text-[15px] leading-5 text-fg-muted">{climbersText(invite.climbers)}</p>
      <PageText>{CREW_SEES}</PageText>
      {error && <GroupNote alert>{error}</GroupNote>}
      <SheetRows>
        <SheetRow title="Start or join another crew" data="crew-other" onTap={() => setOther(true)} />
      </SheetRows>
      <BottomAction>
        <FillButton name="join-crew" disabled={busy} onTap={() => void join()} className="w-full">
          Join
        </FillButton>
      </BottomAction>
    </div>
  );
}
