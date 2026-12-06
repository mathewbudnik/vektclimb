// Settings, Crew (spec 2026-12-04-feed, call 11): the crew's own page moved here from the Crew tab.
// Name, invite code, roster with walls held, crew ink and Leave, as plain rows with pill buttons (Strava pass).
import { Link } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { CREW_MAX_MEMBERS, defaultInk, type CrewMine } from '@vekt/shared';
import { useState, type ReactNode } from 'react';
import { openSeatsLine, wallCount, wallsHeldBy } from '../crew/copy';
import { CREW_KEY, GymNotFoundError, useCrew } from '../crew/useCrew';
import { useGym } from '../gym/GymContext';
import { postCrewInk } from '../profile/api';
import { InkPicker } from '../profile/InkPicker';
import { PersonMenu } from '../safety/PersonMenu';
import { leaveCrew, useMe, useRefreshMe } from '../session';
import { DivisionCrest } from '../stack/DivisionCrest';

/** A hairline pill: the secondary button. */
const pill = 'vekt-press inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border border-hair px-4 text-[15px] font-semibold disabled:opacity-40';
const quiet = 'text-[13px] text-fg-muted';
const heading = 'text-[15px] font-semibold';
const num = 'tabular-nums';

function Code({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex min-h-16 items-center justify-between gap-4 border-t border-hair py-2">
      <div className="flex min-w-0 flex-col">
        <span className={quiet}>Invite code</span>
        <span data-invite-code className="text-[22px] font-semibold tracking-[0.18em] tabular-nums">
          {code}
        </span>
      </div>
      <button
        type="button"
        data-invite-copy
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          } catch {
            /* clipboard can be blocked; the code is on screen */
          }
        }}
        className="vekt-cta shrink-0 text-[15px]"
      >
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}

/** Asks before leaving; opened from the Leave action in the crew header. */
function LeaveConfirm({ onStay }: { onStay: () => void }) {
  const qc = useQueryClient();
  const refreshMe = useRefreshMe();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  return (
    <div role="alertdialog" aria-label="Leave crew" data-leave-confirm className="flex flex-col gap-2 border-t border-hair py-3">
      <p className="text-[15px]">Leave this crew? The last one out closes it.</p>
      <div className="flex items-center gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError(false);
            try {
              await leaveCrew();
              await Promise.all([qc.invalidateQueries({ queryKey: CREW_KEY }), qc.invalidateQueries({ queryKey: ['feed'] }), refreshMe()]);
            } catch {
              setError(true);
              setBusy(false);
            }
          }}
          className={`${pill} text-ink-vermilion-text`}
        >
          Leave crew
        </button>
        <button type="button" onClick={onStay} className={pill}>
          Stay
        </button>
      </div>
      {error && (
        <p id="leave-err" role="alert" data-crew-error className="text-[13px]">
          Could not leave. Try again.
        </p>
      )}
    </div>
  );
}

function Roster({ crew }: { crew: CrewMine }) {
  const open = openSeatsLine(Math.max(0, CREW_MAX_MEMBERS - crew.members.length));
  return (
    <>
      <ul data-roster>
        {crew.members.map((m) => {
          const walls = wallsHeldBy(crew.heldWalls, m.userId);
          const crestFloor = m.maxFloor ?? m.floor;
          return (
          <li key={m.userId} className="flex min-h-14 items-center justify-between gap-3 border-t border-hair py-1.5">
            <span className="flex min-w-0 items-center gap-3 text-[15px] font-semibold">
              {crestFloor != null && <DivisionCrest floor={crestFloor} size={28} animated={false} />}
              <span className="truncate">{m.displayName}</span>
              {m.you ? <span className="text-[13px] font-normal text-fg-muted">you</span> : <PersonMenu userId={m.userId} name={m.displayName} className="-my-2 -ml-2" />}
            </span>
            <span className={`${num} shrink-0 text-[15px] ${walls > 0 ? 'text-yours' : 'text-fg-muted'}`}>{wallCount(walls)}</span>
          </li>
          );
        })}
      </ul>
      {open && <p className={`${quiet} border-t border-hair py-3`}>{open}</p>}
    </>
  );
}

function Joined({ crew }: { crew: CrewMine }) {
  const { info } = useGym();
  const [leaving, setLeaving] = useState(false);
  return (
    <div className="flex flex-col">
      <header data-crew-header className="flex min-h-16 items-center gap-3 pb-2">
        <div className="min-w-0 flex-1">
          <p data-crew-name className="text-[17px] leading-snug font-semibold break-words">
            {crew.name}
          </p>
          <p data-crew-seats className={`${quiet} ${num}`}>
            {crew.members.length} of {CREW_MAX_MEMBERS} climbers · {info.name}
          </p>
        </div>
        <button type="button" aria-expanded={leaving} onClick={() => setLeaving(true)} className={pill}>
          Leave
        </button>
      </header>
      {leaving && <LeaveConfirm onStay={() => setLeaving(false)} />}
      <Code code={crew.inviteCode} />
      <div className="flex flex-col">
        <Roster crew={crew} />
      </div>
      <div className="flex flex-col gap-2 border-t border-hair pt-3">
        <span className={heading}>Crew ink</span>
        <InkPicker current={crew.ink ?? defaultInk(crew.id)} label="Crew ink" note="Your crew always looks indigo to you." save={postCrewInk} refresh={[CREW_KEY]} />
      </div>
    </div>
  );
}

function NoCrew() {
  return (
    <p className="text-[15px] leading-[1.4]">
      <Link to="/feed" search={{ view: 'crew' }} className="vekt-press inline-flex min-h-11 items-center font-medium text-yours">
        Join or start a crew in Feed, Crew.
      </Link>
    </p>
  );
}

export function CrewSettings() {
  const me = useMe();
  const user = me.data ?? undefined;
  const inCrew = user?.profileComplete === true && user.crewId != null;
  const crew = useCrew(inCrew);

  let body: ReactNode;
  if (!inCrew) body = <NoCrew />;
  else if (crew.error instanceof GymNotFoundError)
    body = (
      <p data-gym-missing className="max-w-[34ch] text-[15px] leading-[1.4]">
        We don’t have this gym’s walls yet.
      </p>
    );
  else if (crew.isError)
    body = (
      <div role="alert" className="flex flex-col items-start gap-1">
        <p className="text-[15px]">Could not load your crew.</p>
        <button type="button" onClick={() => void crew.refetch()} className={pill}>
          Try again
        </button>
      </div>
    );
  else if (crew.isPending) body = <p className={quiet} aria-busy="true">Loading your crew</p>;
  else if (crew.data === null) body = <NoCrew />;
  else body = <Joined crew={crew.data} />;

  return <div data-settings-crew className="flex flex-col">{body}</div>;
}
