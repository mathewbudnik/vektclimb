// Plastic's climb card: a bar of the hold colour down the left, the date set, the grade, the wall, then three marks for
// what the climb has (tags, media, a spot: lit when it has one), the setter's initials, a status button and a ⋮ button.
// In select mode (Plastic's list icon) a checkbox leads the card. It only shows a climb and reports taps; the screens
// decide what a tap does.
import { RemixIcon, type RemixName } from '../design/remixIcons';
import { ColorBar } from './Swatch';

export type ClimbCardData = {
  id: string;
  /** The grade as the setter app writes it (V4, 5.10a). */
  grade: string;
  hex: string;
  hex2: string | null;
  /** When the climb went up, or null before it has. */
  setAt: number | null;
  wallName: string;
  setterName: string | null;
  hasTags: boolean;
  hasMedia: boolean;
  /** It has a spot on the wall. */
  placed: boolean;
  statusLabel: string;
};

type Props = {
  climb: ClimbCardData;
  /** Without it (a look-only card) the date, grade and wall are only shown. */
  onOpen?: () => void;
  /** Without it the status is only shown, not a button. */
  onStatus?: () => void;
  /** Without it there is no ⋮. */
  onMenu?: (at: HTMLElement) => void;
  /** Tapping the setter's avatar; without it the avatar is only shown. */
  onSetter?: () => void;
  /** Select mode: a checkbox before the card. */
  selectable?: boolean;
  selected?: boolean;
  onSelect?: () => void;
  /** The checkbox's label; "Select <climb>" by default. */
  selectLabel?: string;
};

const shortDate = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/** "Juliana" → "Ju", as Plastic's avatar; two names → their first letters. */
export const initialsOf = (name: string): string => {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0]!.slice(0, 2);
  return (words[0]![0]! + words[words.length - 1]![0]!).toUpperCase();
};

function Mark({ name, on, label }: { name: RemixName; on: boolean; label: string }) {
  return (
    <span data-mark={name} data-on={on || undefined} title={label} className={on ? 'text-[color:var(--setter-accent)]' : 'text-fg-muted opacity-50'}>
      <RemixIcon name={name} className="size-[18px]" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** The 32 px setter circle. With onSetter it is a button whose hit area grows to 44 px without moving the circle. */
export function SetterAvatar({ setterName, onSetter, label }: { setterName: string | null; onSetter?: () => void; label: string }) {
  const circle = `inline-flex size-8 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold ${setterName ? 'bg-white/[0.1] text-fg' : 'border border-dashed border-fg-muted text-fg-muted'}`;
  if (!onSetter) {
    return (
      <span title={setterName ?? 'No setter'} className={circle}>
        <span aria-hidden="true">{setterName ? initialsOf(setterName) : '?'}</span>
        <span className="sr-only">{setterName ? `Set by ${setterName}` : 'No setter yet'}</span>
      </span>
    );
  }
  return (
    <button
      type="button"
      title={setterName ?? 'No setter'}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onSetter();
      }}
      className="-m-1.5 inline-flex shrink-0 items-center justify-center p-1.5"
    >
      <span aria-hidden="true" className={circle}>
        {setterName ? initialsOf(setterName) : '?'}
      </span>
    </button>
  );
}

export function ClimbCard({ climb, onOpen, onStatus, onMenu, onSetter, selectable = false, selected = false, onSelect, selectLabel }: Props) {
  const name = `${climb.grade} on ${climb.wallName}`;
  const face = (
    <>
      <span className="text-[13px] tabular-nums text-fg-muted">{climb.setAt == null ? 'Not up yet' : shortDate(climb.setAt)}</span>
      <span className="text-[22px] leading-tight font-[800] tabular-nums">{climb.grade}</span>
      <span className="mt-1 truncate text-[15px] text-fg-muted">{climb.wallName}</span>
    </>
  );
  const status = (
    <>
      {/* Plastic's status button leads with a square in the accent colour. */}
      <span aria-hidden="true" className="size-3.5 rounded-[3px] bg-[var(--setter-accent)]" />
      {climb.statusLabel}
    </>
  );
  return (
    <article aria-label={name} data-climb-card={climb.id} className={`relative flex gap-3 rounded-[16px] bg-white/[0.06] p-3 pl-2.5 ${selected ? 'ring-2 ring-[color:var(--setter-accent)]' : ''}`}>
      {selectable && (
        <label className="-my-1 -ml-1 flex min-w-11 cursor-pointer items-center justify-center">
          <input type="checkbox" className="size-5 accent-[color:var(--setter-accent)]" checked={selected} onChange={() => onSelect?.()} aria-label={selectLabel ?? `Select ${name}`} />
        </label>
      )}
      <div className="flex self-stretch [&>span]:h-auto">
        <ColorBar color={{ name: '', hex: climb.hex, hex2: climb.hex2 }} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start gap-2">
          {/* The card's tap area: date, grade and wall. The buttons sit beside it, not inside it. */}
          {onOpen ? (
            <button type="button" onClick={onOpen} className="flex min-h-11 min-w-0 flex-1 flex-col items-start text-left">
              {face}
            </button>
          ) : (
            <div className="flex min-h-11 min-w-0 flex-1 flex-col items-start text-left">{face}</div>
          )}
          {onMenu && (
            <button type="button" aria-haspopup="menu" onClick={(e) => onMenu(e.currentTarget)} aria-label={`More for ${name}`} className="-mt-1 -mr-1.5 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-fg-muted active:bg-white/[0.08]">
              <RemixIcon name="moreVertical" className="size-5" />
            </button>
          )}
        </div>
        <div className="mt-1 flex justify-end gap-2.5">
          <Mark name="tag" on={climb.hasTags} label={climb.hasTags ? 'Has tags' : 'No tags'} />
          <Mark name="image" on={climb.hasMedia} label={climb.hasMedia ? 'Has a photo or video' : 'No photo or video'} />
          <Mark name="mapPin" on={climb.placed} label={climb.placed ? 'Placed on the wall' : 'Not placed yet'} />
        </div>
        <div className="mt-2 flex items-center gap-3">
          <SetterAvatar setterName={climb.setterName} onSetter={onSetter} label={`Change setter for ${name}`} />
          {onStatus ? (
            <button
              type="button"
              onClick={onStatus}
              aria-label={`Status: ${climb.statusLabel}`}
              className="vekt-glass vekt-press ml-auto inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-[15px] font-semibold"
            >
              {status}
            </button>
          ) : (
            <span className="ml-auto inline-flex min-h-11 items-center gap-2 px-4 text-[15px] font-semibold">{status}</span>
          )}
        </div>
      </div>
    </article>
  );
}
