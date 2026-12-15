// One wall on the board: its stretches left to right, who holds each, and what is left in its pool. A wall already
// live is shown as it is, read only.
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import type { SetterClimb, SetterColor, SetterDay, SetterTag, WallKind } from '@vekt/shared';
import { Glass, GlassButton } from '../../design/GlassButton';
import { RemixIcon } from '../../design/remixIcons';
import { SheetRow } from '../../design/sheetKit';
import { Rows } from '../fields';
import { gradeLabel } from '../grades';
import { canTakeStretch, firstOpenPlace, groupWarnings, placed, poolOf, type DayWall } from './board';
import { EntrySheet } from '../EntrySheet';
import { StyleChips } from '../StyleChips';
import { Sheet } from '../Sheet';
import { joinNames } from '../wallList';
import { PoolSheet } from './PoolSheet';
import { applyDrop, planDrop, type DragSource } from './drag';
import { dropId, useDrag, type DragHandlers } from './useDrag';
import { SlotChip } from './SlotChip';
import { AgeChip } from '../age/AgeChip';
import { useSetterWall } from '../api';
import { kindIfKnown, kindOf, layoutFor, useSetterRopes } from '../apiRopes';
import { useGymTags } from '../apiTags';
import { AnchorBoard } from '../ropes/AnchorBoard';
import { SectionStrip } from '../sections/SectionStrip';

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
  releaseSlot: (climb: SetterClimb) => Promise<unknown>;
  /** Claims the stretch if it is open, then takes a stretch's worth of pool slots chosen to pass the crew's checks. */
  takeStretch: (wall: DayWall, n: number) => Promise<unknown>;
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

/** A board action on the lens glass the map's controls use (design/GlassButton.tsx). */
const ACTION = 'min-h-11 shrink-0 justify-center px-5 text-[15px] font-semibold disabled:opacity-40';

const card = 'flex w-56 shrink-0 snap-start flex-col gap-2 rounded-[16px] bg-white/[0.06] p-2';

/** A refusal line inside a sheet. */
const Refusal = ({ text }: { text: string | null }) => (text ? <p className="text-[15px] font-semibold text-ink-vermilion-text" role="alert">{text}</p> : null);

/** A sheet closes once its action went through (null) or needed nothing more (use_move); a refusal keeps it open with the line in it. */
const wentThrough = (code: unknown) => code == null || code === 'use_move';

type CardActions = {
  onPlace: (stretch: number, pos: number) => void;
  onSlot: (c: SetterClimb) => void;
  onClaim: (n: number) => void;
  onAssign: (n: number) => void;
  onRelease: (n: number) => void;
  onTakeStretch: (n: number) => void;
};

type CardsProps = {
  day: SetterDay;
  wall: DayWall;
  admin: boolean;
  busy: boolean;
  warned: Set<string>;
  highlighted: Set<string>;
  /** Press-and-drag for a placed slot; every place is a drop target either way. */
  drag: (src: DragSource) => DragHandlers;
  /** The place being dragged over, as "stretch:pos". */
  overId: string | null;
  colors: Map<string, SetterColor>;
  kind: WallKind;
  /** The wall's kind once the ropes read is in; until then Take my stretch stays hidden. */
  takeKind: WallKind;
  tags: SetterTag[];
  on: CardActions;
};

/** The wall's stretches as cards, each with its places. Every place carries `data-drop` for a drag to land on; your own placed slots can be picked up. */
export function StretchCards({ day, wall, admin, busy, warned, highlighted, drag, overId, colors, kind, takeKind, tags, on }: CardsProps) {
  return (
    <>
      {wall.stretches.map((s) => {
        const mine = s.staffId === day.me;
        const holder = s.staffId ? (mine ? 'You' : (day.names[s.staffId] ?? 'Someone')) : 'open';
        const row = placed(wall, s.n);
        const canRelease = s.staffId !== null && (mine || admin);
        const ring = (pos: number) => (overId === dropId({ stretch: s.n, pos }) ? 'ring-2 ring-fg' : '');
        return (
          <div key={s.n} className={`${card} ${mine ? 'ring-1 ring-white/50' : ''}`}>
            <h3 className="px-1 text-[15px] font-semibold">{s.n + 1} · {holder}</h3>
            <div className="grid grid-cols-2 gap-2">
              {row.map((c, pos) => {
                const spot = { 'data-drop': dropId({ stretch: s.n, pos }) };
                const src: DragSource | null = c && c.claimedBy === day.me && !busy ? { kind: 'slot', climbId: c.id, stretch: s.n, pos } : null;
                return c ? (
                  <div key={pos} {...spot} className={`rounded-lg ${ring(pos)}`}>
                    <SlotChip
                      climb={c}
                      color={colors.get(c.colorId ?? '')}
                      warned={warned.has(c.id)}
                      highlighted={highlighted.has(c.id)}
                      kind={kind}
                      tags={tags}
                      onClick={() => on.onSlot(c)}
                      drag={src ? drag(src) : undefined}
                    />
                  </div>
                ) : mine ? (
                  <button key={pos} type="button" {...spot} aria-label={`Place a slot in place ${pos + 1}`} className={`vekt-press min-h-12 rounded-lg border border-dashed border-hair-strong text-[20px] font-semibold text-fg-muted ${ring(pos)}`} onClick={() => on.onPlace(s.n, pos)}>
                    +
                  </button>
                ) : (
                  <div key={pos} {...spot} className={`min-h-12 rounded-lg border border-dashed border-hair ${ring(pos)}`} />
                );
              })}
            </div>
            {s.staffId === null && (
              <div className="flex gap-2">
                <GlassButton shape="capsule" className={`${ACTION} flex-1`} disabled={busy} onClick={() => on.onClaim(s.n)}>
                  Claim
                </GlassButton>
                {admin && (
                  <GlassButton shape="capsule" className={ACTION} disabled={busy} onClick={() => on.onAssign(s.n)}>
                    Assign…
                  </GlassButton>
                )}
              </div>
            )}
            {canTakeStretch(wall, s.n, day.me, takeKind) && (
              <GlassButton shape="capsule" className={ACTION} disabled={busy} onClick={() => on.onTakeStretch(s.n)}>
                Take my stretch
              </GlassButton>
            )}
            {canRelease && (
              <button type="button" className="min-h-11 text-[15px] font-semibold text-fg-muted" disabled={busy} onClick={() => on.onRelease(s.n)}>
                Release stretch
              </button>
            )}
          </div>
        );
      })}
    </>
  );
}

export function WallBoard({ day, wall, slug, admin, busy, highlighted, warned, refusal, on }: Props) {
  const [pool, setPool] = useState<{ stretch: number; pos: number; picked?: string } | null>(null);
  const [finishing, setFinishing] = useState<string | null>(null);
  const [assigning, setAssigning] = useState<number | null>(null);
  const colors = new Map(day.colors.map((c) => [c.id, c]));
  // Rope walls (round 3): grades read 5.x, and a wall with anchors is drawn anchor by anchor.
  const ropes = useSetterRopes(slug).data;
  const gymTags = useGymTags(slug).data ?? [];
  const kind = kindOf(ropes, wall.id);
  const layout = layoutFor(ropes, wall.id);
  const sheetOpen = pool !== null || finishing !== null || assigning !== null;
  useEffect(() => {
    if (!sheetOpen) return;
    on.sheet(1);
    return () => on.sheet(-1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheetOpen]);
  const live = wall.set?.status === 'current';
  // "has stretch 2" (or "2 and 3") beside a setter who already holds one on this wall.
  const holds = (staffId: string): string => joinNames(wall.stretches.filter((s) => s.staffId === staffId).map((s) => String(s.n + 1)));
  // your own slot opens straight into the finish sheet, with its move and release controls inside it
  const acting = wall.set?.climbs.find((c) => c.id === finishing && c.claimedBy === day.me && wall.set?.status === 'pending') ?? null;
  const left = poolOf(wall);
  const groups = groupWarnings(day.warnings);
  // The wall's line, to tell a spot the app worked out from one a setter tapped (only a boulder wall works spots out).
  const wallLine = useSetterWall(wall.id).data?.polyline;
  const line = kind === 'rope' || !wallLine?.length ? null : wallLine;
  // Press and drag: a pool slot or one of my placed slots onto a place, through the same actions the buttons use.
  const find = (src: DragSource) => wall.set?.climbs.find((c) => c.id === src.climbId && !c.stripped);
  const { bind, ghost, overId, swallowClickCapture, clearSwallow } = useDrag({
    scope: wall.id,
    canDrop: (src, dst) => {
      const plan = planDrop(wall, day.me, admin, src, dst, line);
      return plan.do !== 'none' && plan.do !== 'refuse';
    },
    onDrop: (src, dst) => {
      const climb = find(src);
      if (busy || !dst || !climb) return;
      void applyDrop(planDrop(wall, day.me, admin, src, dst, line), wall, climb, on);
    },
    renderGhost: (src) => {
      const c = find(src);
      return c ? <SlotChip climb={c} color={colors.get(c.colorId ?? '')} warned={false} highlighted={false} kind={kind} tags={gymTags} /> : null;
    },
  });
  // A pool chip on the board: into my first empty place with that slot already picked.
  const pickFromPool = (id: string) => {
    const place = firstOpenPlace(wall, day.me);
    if (place) setPool({ ...place, picked: id });
    else on.say('Claim a stretch first.');
  };

  if (live) {
    const climbs = (wall.set?.climbs ?? []).filter((c) => !c.stripped).sort((a, b) => (a.grade ?? 99) - (b.grade ?? 99));
    return (
      <section id={`wall-${wall.id}`} aria-label={wall.name} className="flex scroll-mt-16 flex-col gap-2 px-4 py-4 lg:px-0">
        <h2 className="flex items-center gap-2 text-[20px] leading-tight font-[800]">
          <Link to="/setter/$gym/wall/$wall" params={{ gym: slug, wall: wall.id }} className="inline-flex min-h-11 items-center gap-0.5">
            {wall.name}
            <RemixIcon name="arrowRightS" className="size-5 text-[#6F6E76]" />
          </Link>
          <span className="rounded-full bg-white/[0.1] px-2 text-[12px] font-semibold">Live</span>
          <AgeChip ageDays={wall.ageDays} rotationWeeks={wall.rotationWeeks} limitWeeks={wall.limitWeeks} where="board" />
        </h2>
        <p className="text-[13px] text-fg-muted">Already up on the wall. Its stretches and slots can’t be changed here.</p>
        <div className="flex flex-wrap gap-2">
          {climbs.map((c) => (
            <SlotChip key={c.id} climb={c} color={colors.get(c.colorId ?? '')} warned={warned.has(c.id)} highlighted={highlighted.has(c.id)} kind={kind} tags={gymTags} />
          ))}
        </div>
      </section>
    );
  }

  return (
    <section id={`wall-${wall.id}`} data-wall={wall.id} aria-label={wall.name} className="flex scroll-mt-16 flex-col gap-2 py-4" onClickCapture={swallowClickCapture} onPointerDownCapture={clearSwallow}>
      <div className="flex items-baseline justify-between gap-3 px-4 lg:px-0">
        <h2 className="text-[20px] leading-tight font-[800]">
          <Link to="/setter/$gym/wall/$wall" params={{ gym: slug, wall: wall.id }} search={{ set: wall.set!.id }} className="inline-flex min-h-11 items-center gap-0.5">
            {wall.name}
            <RemixIcon name="arrowRightS" className="size-5 text-[#6F6E76]" />
          </Link>
          <AgeChip ageDays={wall.ageDays} rotationWeeks={wall.rotationWeeks} limitWeeks={wall.limitWeeks} where="board" />
        </h2>
        <Glass className="shrink-0 rounded-full">
          <Link to="/setter/$gym/wall/$wall" params={{ gym: slug, wall: wall.id }} search={{ set: wall.set!.id }} className="inline-flex min-h-11 items-center justify-center rounded-full px-5 text-[15px] font-semibold">
            Publish…
          </Link>
        </Glass>
      </div>
      {!layout && kind !== 'rope' && <SectionStrip slug={slug} wall={wall} me={day.me} admin={admin} onClaim={(n) => void on.claim(wall, n)} />}
      {layout ? (
        <AnchorBoard
          tags={gymTags}
          day={day}
          wall={wall}
          layout={layout}
          colors={colors}
          admin={admin}
          busy={busy}
          warned={warned}
          highlighted={highlighted}
          onPlace={(stretch, pos) => setPool({ stretch, pos })}
          onSlot={(c) => setFinishing(c.id)}
          onClaim={(n) => void on.claim(wall, n)}
          onAssign={(n) => setAssigning(n)}
          onRelease={(n) => void on.releaseStretch(wall, n)}
        />
      ) : (
      <div className="flex snap-x gap-3 overflow-x-auto px-4 pb-1 lg:flex-wrap lg:overflow-visible lg:px-0">
        <StretchCards
          day={day}
          wall={wall}
          admin={admin}
          busy={busy}
          warned={warned}
          highlighted={highlighted}
          drag={bind}
          overId={overId}
          colors={colors}
          kind={kind}
          takeKind={kindIfKnown(ropes, wall.id) ?? 'rope'}
          tags={gymTags}
          on={{ onPlace: (stretch, pos) => setPool({ stretch, pos }), onSlot: (c) => setFinishing(c.id), onClaim: (n) => void on.claim(wall, n), onAssign: (n) => setAssigning(n), onRelease: (n) => void on.releaseStretch(wall, n), onTakeStretch: (n) => void on.takeStretch(wall, n) }}
        />
      </div>
      )}
      <div className="flex flex-col gap-2 px-4 lg:px-0">
        <p className="text-[13px] font-semibold text-fg-muted">Pool · {left.length} left</p>
        <div className="flex flex-wrap gap-2">
          {left.map((c) => (
            <SlotChip key={c.id} climb={c} color={colors.get(c.colorId ?? '')} warned={warned.has(c.id)} highlighted={highlighted.has(c.id)} kind={kind} tags={gymTags} onClick={busy ? undefined : () => pickFromPool(c.id)} drag={busy || layout ? undefined : bind({ kind: 'pool', climbId: c.id })} />
          ))}
        </div>
      </div>
      {ghost}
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
          tags={gymTags}
          onClose={() => setPool(null)}
          onTake={(id, tag) => {
            const climb = left.find((c) => c.id === id);
            // Refused (lost to someone else, place filled): the sheet stays open and the line is inside it.
            if (climb) void on.take(wall, climb, pool.stretch, pool.pos, tag).then((code) => wentThrough(code) && setPool(null));
          }}
        />
      )}
      {finishing && (
        <EntrySheet
          slug={slug}
          climbId={finishing}
          onClose={() => setFinishing(null)}
          slot={
            acting
              ? {
                  warnings: [...groups.next, ...groups.hands].filter((w) => w.slotIds.includes(acting.id)).map((w) => w.text),
                  busy,
                  refusal,
                  canLeft: (acting.pos ?? 0) > 0,
                  canRight: (acting.pos ?? 0) < wall.stretchSize - 1,
                  move: (dir) => void on.move(acting, (acting.pos ?? 0) + dir),
                  release: () => void on.releaseSlot(acting).then((code) => wentThrough(code) && setFinishing(null)),
                }
              : undefined
          }
        />
      )}
      {assigning !== null && (
        <Sheet label="Assign a stretch" onClose={() => setAssigning(null)}>
          <h2 className="text-[17px] font-semibold">
            {wall.name}: {kind === 'rope' ? 'pair' : 'stretch'} {assigning + 1}
          </h2>
          <p className="text-[15px] text-fg-muted">Who sets it?</p>
          <Refusal text={refusal} />
          <Rows>
            {day.staff.map((p) => (
              <SheetRow
                key={p.id}
                title={p.id === day.me ? `${p.name} (you)` : p.name}
                value={holds(p.id) ? `has ${kind === 'rope' ? 'pair' : 'stretch'} ${holds(p.id)}` : undefined}
                chevron={false}
                attrs={{ disabled: busy, 'data-setter-row': true }}
                onTap={() => void on.assign(wall, assigning, p.id).then((code) => wentThrough(code) && setAssigning(null))}
              />
            ))}
          </Rows>
        </Sheet>
      )}
    </section>
  );
}
