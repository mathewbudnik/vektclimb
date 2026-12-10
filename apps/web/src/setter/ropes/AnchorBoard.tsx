// A rope wall on the board (round 3, track R): anchors left to right, each with its 1 or 2 route places, and each setter's
// pair outlined across the anchor or the two anchors it covers. The pairs are round 2's stretches of two; claiming,
// placing and releasing go through the same actions as a boulder wall's stretch cards.
import type { AnchorLayout, SetterClimb, SetterColor, SetterDay, SetterTag } from '@vekt/shared';
import { anchorsOfPlaces, anchorsOfStretch, anchorsText } from '@vekt/shared';
import { pill } from '../../design/pill';
import { placed, type DayWall } from '../board/board';
import { SlotChip } from '../board/SlotChip';

type Props = {
  day: SetterDay;
  wall: DayWall;
  layout: AnchorLayout;
  colors: Map<string, SetterColor>;
  admin: boolean;
  busy: boolean;
  warned: Set<string>;
  highlighted: Set<string>;
  /** The gym's tags, to name each slot's style. */
  tags: SetterTag[];
  onPlace: (stretch: number, pos: number) => void;
  onSlot: (climb: SetterClimb, mine: boolean) => void;
  onClaim: (n: number) => void;
  onAssign: (n: number) => void;
  onRelease: (n: number) => void;
};

const COL = 88; // px per route place: two chips side by side under an anchor of two

export function AnchorBoard({ day, wall, layout, colors, admin, busy, warned, highlighted, tags, onPlace, onSlot, onClaim, onAssign, onRelease }: Props) {
  const size = wall.stretchSize;
  const anchorAt = anchorsOfPlaces(layout);
  // Usually the plan fills the layout; a plan with more routes than places shows the extra ones past the last anchor.
  const columns = Math.max(anchorAt.length, wall.stretches.length * size);
  // Anchor headers: one per anchor, spanning its places.
  const anchors = layout.places.map((n, i) => ({ anchor: layout.start + i, from: anchorAt.indexOf(layout.start + i), n }));
  return (
    <div className="overflow-x-auto px-4 pb-2 lg:px-0" role="group" aria-label={`${wall.name}: anchors ${layout.start} to ${layout.end}`}>
      <div className="grid gap-x-1 gap-y-1" style={{ gridTemplateColumns: `repeat(${columns}, ${COL}px)`, gridTemplateRows: 'auto auto auto' }}>
        {anchors.map((a) => (
          <div
            key={a.anchor}
            className="flex items-end gap-1 border-l-2 border-hair-strong px-1.5 pb-1 text-[13px] font-semibold text-fg-muted"
            style={{ gridRow: 1, gridColumn: `${a.from + 1} / span ${a.n}` }}
          >
            <span>Anchor</span>
            <span className="tabular-nums text-fg">{a.anchor}</span>
          </div>
        ))}
        {wall.stretches.map((s) => {
          const mine = s.staffId === day.me;
          const holder = s.staffId ? (mine ? 'You' : (day.names[s.staffId] ?? 'Someone')) : null;
          const on = anchorsOfStretch(layout, s.n, size);
          const col = s.n * size + 1;
          const row = placed(wall, s.n);
          return [
            // the pair's outline, behind its places and its footer
            <div
              key={`box-${s.n}`}
              aria-hidden="true"
              className={`rounded-xl border-2 ${mine ? 'border-fg' : s.staffId ? 'border-hair-strong' : 'border-dashed border-hair'}`}
              style={{ gridRow: '2 / 4', gridColumn: `${col} / span ${size}` }}
            />,
            ...row.map((c, pos) => (
              <div key={`p-${s.n}-${pos}`} className="relative z-10 p-1" style={{ gridRow: 2, gridColumn: col + pos }}>
                {c ? (
                  <SlotChip climb={c} color={colors.get(c.colorId ?? '')} warned={warned.has(c.id)} highlighted={highlighted.has(c.id)} kind="rope" tags={tags} onClick={() => onSlot(c, mine)} />
                ) : mine ? (
                  <button type="button" aria-label={`Place a route on ${anchorsText(anchorAt[s.n * size + pos] === undefined ? [] : [anchorAt[s.n * size + pos]!])}`} className="vekt-press min-h-12 w-full rounded-lg border border-dashed border-hair-strong text-[20px] font-semibold text-fg-muted" onClick={() => onPlace(s.n, pos)}>
                    +
                  </button>
                ) : (
                  <div className="min-h-12 rounded-lg border border-dashed border-hair" />
                )}
              </div>
            )),
            <div key={`f-${s.n}`} className="relative z-10 flex flex-col gap-1 px-1.5 pb-1.5" style={{ gridRow: 3, gridColumn: `${col} / span ${size}` }}>
              <p className="truncate text-[13px] font-semibold" title={anchorsText(on)}>
                {s.n + 1} · {holder ?? 'open'}
                <span className="font-normal text-fg-muted"> · {on.length === 1 ? 'one anchor' : on.length === 2 ? 'two anchors' : 'no anchor'}</span>
              </p>
              {s.staffId === null ? (
                <div className="flex gap-1">
                  <button type="button" className={`${pill} min-h-10 flex-1 px-2`} disabled={busy} onClick={() => onClaim(s.n)}>
                    Claim
                  </button>
                  {admin && (
                    <button type="button" className={`${pill} min-h-10 px-2`} disabled={busy} aria-label={`Assign pair ${s.n + 1}`} onClick={() => onAssign(s.n)}>
                      Assign…
                    </button>
                  )}
                </div>
              ) : (
                (mine || admin) && (
                  <button type="button" className="min-h-10 text-left text-[13px] font-semibold text-fg-muted" disabled={busy} onClick={() => onRelease(s.n)}>
                    Release pair
                  </button>
                )
              )}
            </div>,
          ];
        })}
      </div>
    </div>
  );
}
