// Round 4 (track S): a boulder wall's line cut into its stretches, left to right, divided fresh each reset. A taken piece
// shows its holder's initials, yours is outlined, and tapping an open one claims it. The dots under each piece are its
// places: a taken place is filled with its climb's hold colour, where the app has put it on the wall.
import type { SetterColor, SetterDay } from '@vekt/shared';
import { sectionPlace } from '@vekt/shared';
import { RemixIcon } from '../../design/remixIcons';
import { useSetterGym } from '../api';
import { holdLook } from '../../map/holdLook';

type Wall = SetterDay['walls'][number];
type Props = { slug: string; wall: Wall; me: string; admin: boolean; onClaim: (stretch: number) => void };

/** "AB" for Ana Brooks, "An" for Ana: two letters, so two setters with one initial can be told apart. */
export const initialsOf = (name: string | undefined): string => {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0]!.slice(0, 1).toUpperCase() + words[0]!.slice(1, 2).toLowerCase();
  return (words[0]![0]! + words[words.length - 1]![0]!).toUpperCase();
};

export type Piece = {
  stretch: number;
  /** "left", "2nd from left": where the piece is, never a number on its own. */
  place: string;
  holder: string | null;
  mine: boolean;
  /** One per place in the stretch: the colour id of the climb there (null for a climb with no colour), or undefined when empty. */
  places: (string | null | undefined)[];
};

/** The wall's pieces in order, from the day's stretches and the climbs held in them. */
export function piecesOf(wall: Wall, me: string): Piece[] {
  const climbs = (wall.set?.climbs ?? []).filter((c) => !c.stripped && c.stretch != null && c.pos != null);
  return wall.stretches.map((s) => ({
    stretch: s.n,
    place: sectionPlace(s.n, wall.stretches.length),
    holder: s.staffId,
    mine: s.staffId === me,
    places: Array.from({ length: wall.stretchSize }, (_, pos) => {
      const c = climbs.find((x) => x.stretch === s.n && x.pos === pos);
      return c ? c.colorId : undefined;
    }),
  }));
}

// In the map's colours for the hold (map/holdLook.ts), as every setter mark is (owner 2026-12-15).
const paint = (hex: string) => (/^#[0-9a-f]{6}$/i.test(hex) ? holdLook(hex).background : hex);
const dotPaint = (color: SetterColor | undefined): string => (color ? (color.hex2 ? `linear-gradient(135deg, ${paint(color.hex)} 50%, ${paint(color.hex2)} 50%)` : paint(color.hex)) : 'var(--color-fg-muted)');

export function SectionStrip({ slug, wall, me, onClaim }: Props) {
  const gym = useSetterGym(slug).data;
  if (wall.set?.status !== 'pending' || wall.stretches.length === 0) return null;
  const names = new Map(gym?.staff.map((s) => [s.id, s.name]));
  const colors = new Map(gym?.colors.map((c) => [c.id, c]));
  const base = 'flex h-14 min-w-14 flex-1 flex-col items-center justify-center gap-1.5 rounded-b-[12px] px-1';

  return (
    <div className="px-4 lg:px-0">
      <ol aria-label={`${wall.name}: who is setting where`} className="flex gap-1 overflow-x-auto border-t-2 border-fg pb-1">
        {piecesOf(wall, me).map((p) => {
          const who = p.holder ? (names.get(p.holder) ?? 'Someone') : null;
          const dots = (
            <span className="flex w-full justify-around" aria-hidden="true">
              {p.places.map((colorId, pos) => (
                <span
                  key={pos}
                  data-place={colorId === undefined ? 'empty' : 'taken'}
                  className={`size-2 rounded-full border ${colorId === undefined ? 'border-hair-strong' : 'border-fg/30'}`}
                  style={colorId === undefined ? undefined : { background: dotPaint(colors.get(colorId ?? '')) }}
                />
              ))}
            </span>
          );
          return (
            <li key={p.stretch} className="flex min-w-14 flex-1">
              {who === null ? (
                <button
                  type="button"
                  data-piece="open"
                  aria-label={`${wall.name}, ${p.place}: open. Claim it.`}
                  className={`vekt-press ${base} border-x border-b border-dashed border-hair-strong text-fg-muted`}
                  onClick={() => onClaim(p.stretch)}
                >
                  <RemixIcon name="add" className="size-[18px]" />
                  {dots}
                </button>
              ) : (
                <div
                  data-piece={p.mine ? 'mine' : 'taken'}
                  role="img"
                  aria-label={`${wall.name}, ${p.place}: ${p.mine ? 'yours' : who}`}
                  className={`${base} ${p.mine ? 'bg-white/[0.12] ring-1 ring-white/60 ring-inset' : 'bg-white/[0.06]'}`}
                >
                  <span className="text-[13px] leading-none font-semibold">{initialsOf(who)}</span>
                  {dots}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
