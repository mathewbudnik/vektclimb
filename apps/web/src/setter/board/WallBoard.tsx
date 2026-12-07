// One wall on the board: its stretches left to right, who holds each, and what is left in its pool. A wall already
// live is shown as it is, read only.
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import type { SetterClimb, SetterDay, WallKind } from '@vekt/shared';
import { pill } from '../../design/pill';
import { gradeLabel } from '../grades';
import { firstOpenPlace, groupWarnings, placed, poolOf, type DayWall } from './board';
import { EntrySheet } from '../EntrySheet';
import { StyleChips } from '../StyleChips';
import { Sheet } from '../Sheet';
import { joinNames } from '../wallList';
import { PoolSheet } from './PoolSheet';
import { SlotChip } from './SlotChip';
import { AgeChip } from '../age/AgeChip';
import { kindOf, layoutFor, useSetterRopes } from '../apiRopes';
import { AnchorBoard } from '../ropes/AnchorBoard';

export type BoardActions = {
  claim: (wall: DayWall, n: number) => Promise<unknown>;
  /** Shows a line in the board's bar, or inside the open sheet. */
  say: (text: string) => void;
  /** A sheet opened (+1) or closed (-1): the board keeps its bar for when none is open. */
  sheet: (delta: number) => void;
  /** A head setter gives an open stretch to a setter. */
  assign: (wall: DayWall, n: number, staffId: string) => Promise<unknown>;
  releaseStretch: (wall: DayWall, n: number) => Promise<unknown>;
  /** Resolves to null when the slot was taken, else the refusal's code. */
  take: (wall: DayWall, climb: SetterClimb, stretch: number, pos: number, tag: string | null) => Promise<string | null>;
  move: (climb: SetterClimb, pos: number) => Promise<unknown>;
  setStyle: (climb: SetterClimb, tag: string | null) => Promise<unknown>;
  releaseSlot: (climb: SetterClimb) => Promise<unknown>;
};

type Props = {
  day: SetterDay;
  wall: DayWall;
  slug: string;
  admin: boolean;
  busy: boolean;
  /** Slots a warning names that the setter tapped: ringed. */
  highlighted: Set<string>;
  /** Slots any warning names: marked. */
  warned: Set<string>;
  /** The board's last refusal, when it belongs in an open sheet. */
  refusal: string | null;
  on: BoardActions;
};

const card = 'flex w-56 shrink-0 snap-start flex-col gap-2 rounded-xl border p-2';

/** A refusal line inside a sheet. */
const Refusal = ({ text }: { text: string | null }) => (text ? <p className="text-[15px] font-semibold text-ink-vermilion-text" role="alert">{text}</p> : null);

/** A sheet closes once its action went through (null) or needed nothing more (use_move); a refusal keeps it open with the line in it. */
const wentThrough = (code: unknown) => code == null || code === 'use_move';

function SlotActions({ climb, wall, color, warnings, busy, refusal, on, onFinish, onClose, kind }: { climb: SetterClimb; wall: DayWall; color: string; warnings: string[]; busy: boolean; refusal: string | null; on: BoardActions; onFinish: () => void; onClose: () => void; kind: WallKind }) {
  const [styling, setStyling] = useState(false);
  const pos = climb.pos ?? 0;
  const done = (run: Promise<unknown>) => void run.then((code) => wentThrough(code) && onClose());
  const item = 'min-h-11 w-full justify-start';
  if (styling) {
    return (
      <Sheet label="Change style" onClose={onClose}>
        <h2 className="text-[17px] font-semibold">{color} {gradeLabel(climb.grade, kind)}: style</h2>
        <Refusal text={refusal} />
        <StyleChips groups={['holds', 'movement']} single value={climb.tags.filter((t) => !t.startsWith('terrain-'))} disabled={busy} onChange={([t]) => done(on.setStyle(climb, t ?? null))} />
        <button type="button" className={pill} disabled={busy} onClick={() => done(on.setStyle(climb, null))}>
          No style
        </button>
      </Sheet>
    );
  }
  return (
    <Sheet label="Slot actions" onClose={onClose}>
      <h2 className="text-[17px] font-semibold">{color} {gradeLabel(climb.grade, kind)}</h2>
      {warnings.map((w) => (
        <p key={w} className="text-[15px] text-ink-vermilion-text">{w}</p>
      ))}
      <Refusal text={refusal} />
      <button type="button" className={`${pill} ${item}`} disabled={busy || pos === 0} onClick={() => done(on.move(climb, pos - 1))}>
        Move left
      </button>
      <button type="button" className={`${pill} ${item}`} disabled={busy || pos >= wall.stretchSize - 1} onClick={() => done(on.move(climb, pos + 1))}>
        Move right
      </button>
      <button type="button" className={`${pill} ${item}`} onClick={() => setStyling(true)}>
        Change style
      </button>
      <button type="button" className={`${pill} ${item}`} disabled={busy} onClick={() => done(on.releaseSlot(climb))}>
        Release
      </button>
      <button type="button" className={`${pill} ${item}`} onClick={onFinish}>
        Finish
      </button>
    </Sheet>
  );
}

export function WallBoard({ day, wall, slug, admin, busy, highlighted, warned, refusal, on }: Props) {
  const [pool, setPool] = useState<{ stretch: number; pos: number; picked?: string } | null>(null);
  const [actionsFor, setActionsFor] = useState<string | null>(null);
  const [finishing, setFinishing] = useState<string | null>(null);
  const [assigning, setAssigning] = useState<number | null>(null);
  const colors = new Map(day.colors.map((c) => [c.id, c]));
  // Rope walls (round 3): grades read 5.x, and a wall with anchors is drawn anchor by anchor.
  const ropes = useSetterRopes(slug).data;
  const kind = kindOf(ropes, wall.id);
  const layout = layoutFor(ropes, wall.id);
  const sheetOpen = pool !== null || actionsFor !== null || finishing !== null || assigning !== null;
  useEffect(() => {
    if (!sheetOpen) return;
    on.sheet(1);
    return () => on.sheet(-1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheetOpen]);
  const live = wall.set?.status === 'current';
  // "has stretch 2" (or "2 and 3") beside a setter who already holds one on this wall.
  const holds = (staffId: string): string => joinNames(wall.stretches.filter((s) => s.staffId === staffId).map((s) => String(s.n + 1)));
  const acting = wall.set?.climbs.find((c) => c.id === actionsFor && c.claimedBy === day.me) ?? null;
  const left = poolOf(wall);
  const groups = groupWarnings(day.warnings);
  // A pool chip on the board: into my first empty place with that slot already picked.
  const pickFromPool = (id: string) => {
    const place = firstOpenPlace(wall, day.me);
    if (place) setPool({ ...place, picked: id });
    else on.say('Claim a stretch first.');
  };

  if (live) {
    const climbs = (wall.set?.climbs ?? []).filter((c) => !c.stripped).sort((a, b) => (a.grade ?? 99) - (b.grade ?? 99));
    return (
      <section aria-label={wall.name} className="flex flex-col gap-2 px-4 py-4 lg:px-0">
        <h2 className="flex items-center gap-2 text-[17px] font-semibold">
          <Link to="/setter/$gym/wall/$wall" params={{ gym: slug, wall: wall.id }} className="underline underline-offset-4">
            {wall.name}
          </Link>
          <span className="rounded-full bg-tile px-2 text-[12px] font-semibold">Live</span>
          <AgeChip ageDays={wall.ageDays} rotationWeeks={wall.rotationWeeks} where="board" />
        </h2>
        <p className="text-[13px] text-fg-muted">Already up on the wall. Its stretches and slots can’t be changed here.</p>
        <div className="flex flex-wrap gap-2">
          {climbs.map((c) => (
            <SlotChip key={c.id} climb={c} color={colors.get(c.colorId ?? '')} warned={warned.has(c.id)} highlighted={highlighted.has(c.id)} kind={kind} />
          ))}
        </div>
      </section>
    );
  }

  return (
    <section aria-label={wall.name} className="flex flex-col gap-2 py-4">
      <div className="flex items-baseline justify-between gap-3 px-4 lg:px-0">
        <h2 className="text-[17px] font-semibold">
          <Link to="/setter/$gym/wall/$wall" params={{ gym: slug, wall: wall.id }} search={{ set: wall.set!.id }} className="underline underline-offset-4">
            {wall.name}
          </Link>
          <AgeChip ageDays={wall.ageDays} rotationWeeks={wall.rotationWeeks} where="board" />
        </h2>
        <Link to="/setter/$gym/wall/$wall" params={{ gym: slug, wall: wall.id }} search={{ set: wall.set!.id }} className="inline-flex min-h-11 items-center text-[13px] font-semibold text-fg-muted underline underline-offset-2">
          Publish…
        </Link>
      </div>
      {layout ? (
        <AnchorBoard
          day={day}
          wall={wall}
          layout={layout}
          colors={colors}
          admin={admin}
          busy={busy}
          warned={warned}
          highlighted={highlighted}
          onPlace={(stretch, pos) => setPool({ stretch, pos })}
          onSlot={(c, mine) => (mine ? setActionsFor(c.id) : setFinishing(c.id))}
          onClaim={(n) => void on.claim(wall, n)}
          onAssign={(n) => setAssigning(n)}
          onRelease={(n) => void on.releaseStretch(wall, n)}
        />
      ) : (
      <div className="flex snap-x gap-3 overflow-x-auto px-4 pb-1 lg:flex-wrap lg:overflow-visible lg:px-0">
        {wall.stretches.map((s) => {
          const mine = s.staffId === day.me;
          const holder = s.staffId ? (mine ? 'You' : (day.names[s.staffId] ?? 'Someone')) : 'open';
          const row = placed(wall, s.n);
          const canRelease = s.staffId !== null && (mine || admin);
          return (
            <div key={s.n} className={`${card} ${mine ? 'border-fg' : 'border-hair'}`}>
              <h3 className="px-1 text-[15px] font-semibold">{s.n + 1} · {holder}</h3>
              <div className="grid grid-cols-2 gap-2">
                {row.map((c, pos) =>
                  c ? (
                    <SlotChip
                      key={pos}
                      climb={c}
                      color={colors.get(c.colorId ?? '')}
                      warned={warned.has(c.id)}
                      highlighted={highlighted.has(c.id)}
                      onClick={() => (mine ? setActionsFor(c.id) : setFinishing(c.id))}
                    />
                  ) : mine ? (
                    <button key={pos} type="button" aria-label={`Place a slot in place ${pos + 1}`} className="vekt-press min-h-12 rounded-lg border border-dashed border-hair-strong text-[20px] font-semibold text-fg-muted" onClick={() => setPool({ stretch: s.n, pos })}>
                      +
                    </button>
                  ) : (
                    <div key={pos} className="min-h-12 rounded-lg border border-dashed border-hair" />
                  ),
                )}
              </div>
              {s.staffId === null && (
                <div className="flex gap-2">
                  <button type="button" className={`${pill} flex-1`} disabled={busy} onClick={() => void on.claim(wall, s.n)}>
                    Claim
                  </button>
                  {admin && (
                    <button type="button" className={pill} disabled={busy} onClick={() => setAssigning(s.n)}>
                      Assign…
                    </button>
                  )}
                </div>
              )}
              {canRelease && (
                <button type="button" className="min-h-11 text-[15px] font-semibold text-fg-muted" disabled={busy} onClick={() => void on.releaseStretch(wall, s.n)}>
                  Release stretch
                </button>
              )}
            </div>
          );
        })}
      </div>
      )}
      <div className="flex flex-col gap-2 px-4 lg:px-0">
        <p className="text-[13px] font-semibold text-fg-muted">Pool · {left.length} left</p>
        <div className="flex flex-wrap gap-2">
          {left.map((c) => (
            <SlotChip key={c.id} climb={c} color={colors.get(c.colorId ?? '')} warned={warned.has(c.id)} highlighted={highlighted.has(c.id)} kind={kind} onClick={busy ? undefined : () => pickFromPool(c.id)} />
          ))}
        </div>
      </div>
      {pool && (
        <PoolSheet
          day={day}
          wall={wall}
          stretch={pool.stretch}
          pos={pool.pos}
          picked={pool.picked}
          busy={busy}
          refusal={refusal}
          ropes={ropes}
          onClose={() => setPool(null)}
          onTake={(id, tag) => {
            const climb = left.find((c) => c.id === id);
            // Refused (lost to someone else, place filled): the sheet stays open and the line is inside it.
            if (climb) void on.take(wall, climb, pool.stretch, pool.pos, tag).then((code) => wentThrough(code) && setPool(null));
          }}
        />
      )}
      {acting && <SlotActions climb={acting} wall={wall} color={colors.get(acting.colorId ?? '')?.name ?? 'No colour'} warnings={[...groups.next, ...groups.hands].filter((w) => w.slotIds.includes(acting.id)).map((w) => w.text)} busy={busy} refusal={refusal} on={on} onFinish={() => { setFinishing(acting.id); setActionsFor(null); }} onClose={() => setActionsFor(null)} kind={kind} />}
      {finishing && <EntrySheet slug={slug} climbId={finishing} onClose={() => setFinishing(null)} />}
      {assigning !== null && (
        <Sheet label="Assign a stretch" onClose={() => setAssigning(null)}>
          <h2 className="text-[17px] font-semibold">
            {wall.name}: {kind === 'rope' ? 'pair' : 'stretch'} {assigning + 1}
          </h2>
          <p className="text-[15px] text-fg-muted">Who sets it?</p>
          <Refusal text={refusal} />
          <ul className="flex flex-col divide-y divide-hair border-y border-hair">
            {day.staff.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  className="vekt-press flex min-h-12 w-full items-center text-left text-[15px] font-semibold disabled:opacity-40"
                  disabled={busy}
                  onClick={() => void on.assign(wall, assigning, p.id).then((code) => wentThrough(code) && setAssigning(null))}
                >
                  {p.id === day.me ? `${p.name} (you)` : p.name}
                  {holds(p.id) && <span className="ml-2 font-normal text-fg-muted">has {kind === 'rope' ? 'pair' : 'stretch'} {holds(p.id)}</span>}
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="min-h-11 text-[15px] font-semibold text-fg-muted" onClick={() => setAssigning(null)}>
            Cancel
          </button>
        </Sheet>
      )}
    </section>
  );
}
