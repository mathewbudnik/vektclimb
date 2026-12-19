// The pages that lead from a climb to its climbers and from one climber to the next: who sent it, followers and
// following, a set of climbs, and a climber's fuller page. Rows and type are the sheet kit's. MOCK-UP, see social.ts.
import { useState, type ReactNode } from 'react';
import { RemixIcon } from '../design/remixIcons';
import { AvatarChip, GradeChip, SheetRow, SheetRows, StarIcon } from '../design/sheetKit';
import { GYM_TZ } from '../feed/cards/parts';
import { MUTED, QUIET, Quiet, Retry, SectionHead } from '../you/sheetParts';
import { useClimberMore, useFollows, useSenders, type ClimberMore, type ClimbSet, type Sender, type SharedClimb } from './social';

const DAY = 864e5;
const dayKey = (at: number) => new Date(at).toLocaleDateString('en-CA', { timeZone: GYM_TZ });
/** "Today", "Yesterday", "Tuesday" inside a week, then "Dec 4". */
export function when(at: number, now: number): string {
  if (dayKey(at) === dayKey(now)) return 'Today';
  if (dayKey(at) === dayKey(now - DAY)) return 'Yesterday';
  return new Date(at).toLocaleDateString('en-US', now - at < 6 * DAY ? { weekday: 'long', timeZone: GYM_TZ } : { month: 'short', day: 'numeric', timeZone: GYM_TZ });
}

// ----- who sent it -----

function SenderRow({ s, now, onPerson }: { s: Sender; now: number; onPerson: (id: string) => void }) {
  return (
    <SheetRow
      data={`sender-${s.userId}`}
      leading={<AvatarChip name={s.name} size="md" />}
      title={s.own ? 'You' : s.name}
      sub={`${s.flash ? 'Flashed' : 'Sent'} · ${when(s.at, now)}${s.feels ? ` · felt like ${s.feels}` : ''}`}
      value={
        s.stars ? (
          <span aria-label={`${s.stars} stars`} className="flex items-center gap-1">
            {s.stars}
            <StarIcon filled className="size-3.5" />
          </span>
        ) : undefined
      }
      onTap={() => onPerson(s.userId)}
    />
  );
}

export function SendersPage({ climbId, onPerson }: { climbId: string; onPerson: (id: string) => void }) {
  const q = useSenders(climbId);
  const now = Date.now();
  if (q.isPending) return <Quiet busy>Loading.</Quiet>;
  if (q.isError) return <Retry name="senders" what="Couldn't load who sent it." onRetry={() => void q.refetch()} />;
  const { people, hidden } = q.data;
  const week = people.filter((p) => now - p.at < 7 * DAY);
  const before = people.filter((p) => now - p.at >= 7 * DAY);
  const group = (title: string, rows: Sender[]) =>
    rows.length > 0 && (
      <>
        <SectionHead title={title} aside={String(rows.length)} />
        <SheetRows>
          {rows.map((s) => (
            <SenderRow key={s.userId} s={s} now={now} onPerson={onPerson} />
          ))}
        </SheetRows>
      </>
    );
  return (
    <div data-senders={people.length}>
      {people.length === 0 && hidden === 0 && <Quiet>Nobody has sent it yet.</Quiet>}
      {group('This week', week)}
      {group('Earlier', before)}
      {hidden > 0 && <Quiet>{hidden === 1 ? '1 more climber keeps' : `${hidden} more climbers keep`} their sends private.</Quiet>}
    </div>
  );
}

/** Option B: the senders on the climb's own sheet, as faces and a line. */
export function SentByRow({ climbId, onTap }: { climbId: string; onTap: () => void }) {
  const q = useSenders(climbId);
  const people = q.data?.people ?? [];
  if (people.length === 0) return null;
  const others = people.length - 1 + (q.data?.hidden ?? 0);
  const first = people[0]!;
  return (
    <SheetRows>
      <SheetRow
        data="sent-by"
        leading={
          <span className="flex -space-x-2.5">
            {people.slice(0, 3).map((p) => (
              <span key={p.userId} className="rounded-full bg-[#26262B] ring-2 ring-[#26262B]">
                <AvatarChip name={p.name} size="sm" />
              </span>
            ))}
          </span>
        }
        title={`Sent by ${first.own ? 'you' : first.name.split(' ')[0]}${others > 0 ? ` and ${others} ${others === 1 ? 'other' : 'others'}` : ''}`}
        onTap={onTap}
      />
    </SheetRows>
  );
}

// ----- followers and following -----

export function PeoplePage({ userId, which, onPerson }: { userId: string; which: 'followers' | 'following'; onPerson: (id: string) => void }) {
  const q = useFollows(userId, which);
  if (q.isPending) return <Quiet busy>Loading.</Quiet>;
  if (q.isError) return <Retry name="people" what="Couldn't load this list." onRetry={() => void q.refetch()} />;
  if (q.data.people.length === 0) return <Quiet>{which === 'followers' ? 'No followers yet.' : 'Not following anyone yet.'}</Quiet>;
  return (
    <div data-people={which}>
      <SheetRows>
        {q.data.people.map((p) => (
          <SheetRow key={p.userId} data={`person-${p.userId}`} leading={<AvatarChip name={p.name} size="md" />} title={p.own ? 'You' : p.name} sub={p.hardest ? `${p.gym} · Hardest ${p.hardest}` : p.gym} onTap={() => onPerson(p.userId)} />
        ))}
      </SheetRows>
    </div>
  );
}

// ----- climbs -----

function ClimbRows({ climbs, onClimb, more }: { climbs: SharedClimb[]; onClimb: (id: string) => void; more?: ReactNode }) {
  const now = Date.now();
  return (
    <SheetRows>
      {climbs.map((c) => (
        <SheetRow key={c.climbId} data={`climb-${c.climbId}`} leading={<GradeChip grade={c.grade} colour={c.holdColor} size="md" />} title={c.wall} sub={`${c.flash ? 'Flashed' : 'Sent'} · ${when(c.at, now)}`} onTap={() => onClimb(c.climbId)} />
      ))}
      {more}
    </SheetRows>
  );
}

export const climbsTitle = (set: ClimbSet, name: string): string => (set === 'both' ? `You and ${name}` : set === 'theirs' ? `Only ${name}` : `${name}'s sends`);

export function ClimbsPage({ userId, set, onClimb }: { userId: string; set: ClimbSet; onClimb: (id: string) => void }) {
  const q = useClimberMore(userId);
  if (!q.data) return <Quiet busy>Loading.</Quiet>;
  return (
    <div data-climbs={set}>
      <p className="px-5 pt-3 text-[15px]" style={{ color: MUTED }}>
        {set === 'both' ? 'On the walls now, sent by both of you.' : set === 'theirs' ? "On the walls now. You haven't sent these." : 'On the walls now.'}
      </p>
      <ClimbRows climbs={q.data[set]} onClimb={onClimb} />
    </div>
  );
}

// ----- a climber's fuller page -----

export type SocialNav = { onPeople: (which: 'followers' | 'following') => void; onClimbs: (set: ClimbSet) => void; onClimb: (id: string) => void };

/** Followers and following, then the body facts they chose to fill in. */
export function FollowLine({ userId, nav }: { userId: string; nav: SocialNav }) {
  const m = useClimberMore(userId).data;
  const count = (n: number, word: string, which: 'followers' | 'following') => (
    <button type="button" data-follow-count={which} onClick={() => nav.onPeople(which)} className="vekt-press flex min-h-11 cursor-pointer items-center gap-1.5 text-[15px]">
      <b className="font-semibold tabular-nums">{n}</b>
      <span style={{ color: MUTED }}>{word}</span>
    </button>
  );
  return (
    <div className="flex min-h-11 items-center gap-5 px-5 pt-1">
      {m && (
        <>
          {count(m.followers, m.followers === 1 ? 'follower' : 'followers', 'followers')}
          {count(m.following, 'following', 'following')}
          {m.height && (
            <span className="ml-auto text-[14px] tabular-nums" style={{ color: MUTED }}>
              {m.height}
              {m.reach ? `, reach ${m.reach}` : ''}
            </span>
          )}
        </>
      )}
    </div>
  );
}

const FIRST = 3;

function Together({ m, nav }: { m: ClimberMore; nav: SocialNav }) {
  return (
    <>
      <SectionHead title="You two" aside="On the walls now" />
      <SheetRows>
        <SheetRow data="both" title="Both sent" value={String(m.both.length)} onTap={() => nav.onClimbs('both')} />
        <SheetRow data="theirs" title="They sent, you haven't" value={String(m.theirs.length)} onTap={() => nav.onClimbs('theirs')} />
      </SheetRows>
    </>
  );
}

function UpNow({ m, nav, all = false }: { m: ClimberMore; nav: SocialNav; all?: boolean }) {
  const shown = all ? m.up : m.up.slice(0, FIRST);
  return (
    <>
      <SectionHead title="Sends" aside="On the walls now" />
      <ClimbRows climbs={shown} onClimb={nav.onClimb} more={m.up.length > shown.length && <SheetRow data="sends-all" title={`Show all ${m.up.length} sends`} chevron={false} onTap={() => nav.onClimbs('up')} />} />
    </>
  );
}

function Style({ m }: { m: ClimberMore }) {
  if (m.style.length === 0) return null;
  return (
    <>
      <SectionHead title="Climbs most" />
      <p data-style className="px-5 pt-4 text-[16px] leading-[1.4]">
        {m.style.join(', ')}
      </p>
    </>
  );
}

/** Option A: one page to scroll. Option B: the same parts behind three tabs, as Kaya has them. */
export function ClimberParts({ userId, look, nav, grades, sessions }: { userId: string; look: 'a' | 'b'; nav: SocialNav; grades: ReactNode; sessions: ReactNode }) {
  const m = useClimberMore(userId).data;
  const [tab, setTab] = useState<'sends' | 'sessions' | 'grades'>('sends');
  if (!m) return <Quiet busy>Loading.</Quiet>;
  if (look === 'a')
    return (
      <>
        <Together m={m} nav={nav} />
        <UpNow m={m} nav={nav} />
        {grades}
        <Style m={m} />
        {sessions}
      </>
    );
  return (
    <>
      <div role="tablist" aria-label="Climber" className="mt-6 grid grid-cols-3 border-b border-white/[0.12] px-5">
        {(['sends', 'sessions', 'grades'] as const).map((t) => (
          <button key={t} type="button" role="tab" data-tab={t} aria-selected={tab === t} onClick={() => setTab(t)} className="relative min-h-11 cursor-pointer text-[15px] font-semibold capitalize" style={{ color: tab === t ? undefined : QUIET }}>
            {t}
            {tab === t && <span aria-hidden className="absolute inset-x-3 -bottom-px h-[2px] rounded-full bg-fg" />}
          </button>
        ))}
      </div>
      {tab === 'sends' && (
        <>
          <Together m={m} nav={nav} />
          <UpNow m={m} nav={nav} all />
        </>
      )}
      {tab === 'sessions' && sessions}
      {tab === 'grades' && (
        <>
          {grades}
          <Style m={m} />
        </>
      )}
    </>
  );
}

/** The arrow after a number that opens something. */
export const Opens = () => <RemixIcon name="arrowRightS" className="size-[18px] text-fg-muted" />;
