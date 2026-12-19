// The pages that lead from a climb to its climbers and from one climber to the next: who sent it, and a climber's
// followers and following. Kept to one quiet list each (owner 2026-12-18: minimal, subtle, few presses).
import type { ClimberSend } from '@vekt/shared';
import { AvatarChip, GradeChip, SheetRow, SheetRows } from '../design/sheetKit';
import { GYM_TZ } from '../feed/cards/parts';
import { MUTED, Quiet, Retry, SectionHead } from '../you/sheetParts';
import { useFollowList, useSenders, type FollowSide } from './social';

const DAY = 864e5;
const dayKey = (at: number) => new Date(at).toLocaleDateString('en-CA', { timeZone: GYM_TZ });
/** "Today", "Yesterday", "Tuesday" inside a week, then "Dec 4". */
export function when(at: number, now: number): string {
  if (dayKey(at) === dayKey(now)) return 'Today';
  if (dayKey(at) === dayKey(now - DAY)) return 'Yesterday';
  return new Date(at).toLocaleDateString('en-US', { timeZone: GYM_TZ, ...(now - at < 6 * DAY ? { weekday: 'long' } : { month: 'short', day: 'numeric' }) });
}
const sentLine = (s: { flash: boolean; at: number }, now: number) => `${s.flash ? 'Flashed' : 'Sent'} · ${when(s.at, now)}`;

export function SendersPage({ climbId, onPerson }: { climbId: string; onPerson: (id: string) => void }) {
  const q = useSenders(climbId);
  if (q.isPending) return <Quiet busy>Loading.</Quiet>;
  if (q.isError) return <Retry name="senders" what="Couldn't load who sent it." onRetry={() => void q.refetch()} />;
  const { people, unnamed } = q.data;
  const now = Date.now();
  return (
    <div data-senders={people.length}>
      {people.length === 0 && unnamed === 0 && <Quiet>Nobody has sent it yet.</Quiet>}
      {people.length > 0 && (
        <SheetRows>
          {people.map((s) => (
            <SheetRow key={s.userId} data={`sender-${s.userId}`} leading={<AvatarChip name={s.name} size="md" />} title={s.own ? 'You' : s.name} sub={sentLine(s, now)} onTap={() => onPerson(s.userId)} />
          ))}
        </SheetRows>
      )}
      {unnamed > 0 && <Quiet>{people.length === 0 ? `${unnamed} sent it. Their names aren’t shown.` : `${unnamed} more sent it. Their names aren’t shown.`}</Quiet>}
    </div>
  );
}

export function PeoplePage({ userId, side, onPerson }: { userId: string; side: FollowSide; onPerson: (id: string) => void }) {
  const q = useFollowList(userId, side);
  if (q.isPending) return <Quiet busy>Loading.</Quiet>;
  if (q.isError) return <Retry name="people" what="Couldn't load this list." onRetry={() => void q.refetch()} />;
  if (q.data.people.length === 0) return <Quiet>{side === 'followers' ? 'No followers yet.' : 'Not following anyone yet.'}</Quiet>;
  return (
    <div data-people={side}>
      <SheetRows>
        {q.data.people.map((p) => (
          <SheetRow key={p.userId} data={`person-${p.userId}`} leading={<AvatarChip name={p.name} size="md" />} title={p.own ? 'You' : p.name} value={p.grade ?? undefined} onTap={() => onPerson(p.userId)} />
        ))}
      </SheetRows>
    </div>
  );
}

/** "8 followers  4 following", as text that opens each list. */
export function FollowLine({ follows, onPeople }: { follows: { followers: number; following: number }; onPeople: (side: FollowSide) => void }) {
  return (
    <div className="flex gap-5 px-5 pt-1">
      {(['followers', 'following'] as const).map((side) => (
        <button key={side} type="button" data-follow-count={side} onClick={() => onPeople(side)} className="flex min-h-11 cursor-pointer items-center gap-1.5 text-[15px] transition-opacity active:opacity-60">
          <b className="font-semibold tabular-nums">{follows[side]}</b>
          <span style={{ color: MUTED }}>{side === 'followers' && follows.followers === 1 ? 'follower' : side}</span>
        </button>
      ))}
    </div>
  );
}

const FIRST_SENDS = 3;

/** Their climbs on the walls now: the latest few, then all of them in place. One you have sent too says so. */
export function SendsUpNow({ up, all, onShowAll, onClimb }: { up: ClimberSend[]; all: boolean; onShowAll: () => void; onClimb: (id: string) => void }) {
  if (up.length === 0) return null;
  const shown = all ? up : up.slice(0, FIRST_SENDS);
  const now = Date.now();
  return (
    <>
      <SectionHead title="Sends" aside="On the walls now" />
      <SheetRows>
        {shown.map((s) => (
          <SheetRow key={s.climbId} data={`climb-${s.climbId}`} leading={<GradeChip grade={s.grade} colour={s.holdColor} size="md" />} title={s.wall} sub={`${sentLine(s, now)}${s.youSent ? ' · You sent it too' : ''}`} onTap={() => onClimb(s.climbId)} />
        ))}
        {up.length > shown.length && <SheetRow data="sends-all" title={`Show all ${up.length} sends`} chevron={false} onTap={onShowAll} />}
      </SheetRows>
    </>
  );
}
