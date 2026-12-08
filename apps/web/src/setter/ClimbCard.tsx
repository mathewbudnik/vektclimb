// Plastic's climb card: a bar of the hold colour down the left, the date set, the grade, the wall, then three marks for
// what the climb has (tags, a photo, a spot: lit when it has one), the setter's initials, a status button and a ⋮ button.
// It only shows a climb and reports taps; the screens decide what a tap does.
import type { SetterColor } from '@vekt/shared';
import { RemixIcon, type RemixName } from '../design/remixIcons';
import { ColorBar } from './Swatch';

type Paint = Pick<SetterColor, 'name' | 'hex' | 'hex2'>;

type Props = {
  color: Paint | undefined;
  /** The grade as the setter app writes it (V4, 5.10a). */
  grade: string;
  wallName: string;
  /** When the climb went up, or null before it has. */
  setDate: number | null;
  setter: { name: string; initials: string } | null;
  hasTags: boolean;
  hasPhoto: boolean;
  hasSpot: boolean;
  /** The status as words ("Complete", "Not set"); `done` fills its box. */
  status: { label: string; done: boolean };
  /** A tap on the card itself (Plastic opens the climb). */
  onOpen?: () => void;
  onStatus?: () => void;
  onMore?: () => void;
};

const shortDate = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

function Mark({ name, on, label }: { name: RemixName; on: boolean; label: string }) {
  return (
    <span data-mark={name} data-on={on || undefined} title={label} className={on ? 'text-indigo' : 'text-fg-muted opacity-50'}>
      <RemixIcon name={name} className="size-[18px]" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function ClimbCard({ color, grade, wallName, setDate, setter, hasTags, hasPhoto, hasSpot, status, onOpen, onStatus, onMore }: Props) {
  const name = `${color?.name ?? 'No colour'} ${grade}`;
  return (
    <article aria-label={name} className="relative flex gap-3 rounded-xl border border-hair bg-bg p-3 pl-2.5">
      <div className="flex self-stretch [&>span]:h-auto">
        <ColorBar color={color} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start gap-2">
          {/* The card's tap area: date, grade and wall. The buttons sit beside it, not inside it. */}
          <button type="button" onClick={onOpen} disabled={!onOpen} className="flex min-h-11 min-w-0 flex-1 flex-col items-start text-left disabled:cursor-default">
            <span className="text-[13px] tabular-nums text-fg-muted">{setDate == null ? 'Not up yet' : shortDate(setDate)}</span>
            <span className="text-[20px] font-semibold leading-tight tabular-nums">{grade}</span>
            <span className="mt-1 truncate text-[15px] text-fg-muted">{wallName}</span>
          </button>
          <button type="button" onClick={onMore} disabled={!onMore} aria-label={`More for ${name}`} className="-mr-1.5 -mt-1 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-fg-muted hover:bg-tile disabled:opacity-40">
            <RemixIcon name="moreVertical" className="size-5" />
          </button>
        </div>
        <div className="mt-1 flex justify-end gap-2.5">
          <Mark name="tag" on={hasTags} label={hasTags ? 'Has tags' : 'No tags'} />
          <Mark name="image" on={hasPhoto} label={hasPhoto ? 'Has a photo' : 'No photo'} />
          <Mark name="mapPin" on={hasSpot} label={hasSpot ? 'Placed on the wall' : 'Not placed yet'} />
        </div>
        <div className="mt-2 flex items-center gap-3">
          <span title={setter?.name ?? 'No setter'} className={`inline-flex size-8 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold ${setter ? 'bg-tile text-fg' : 'border border-dashed border-fg-muted text-fg-muted'}`}>
            <span aria-hidden="true">{setter?.initials ?? '?'}</span>
            <span className="sr-only">{setter ? `Set by ${setter.name}` : 'No setter yet'}</span>
          </span>
          <button
            type="button"
            onClick={onStatus}
            disabled={!onStatus}
            aria-label={`Status: ${status.label}`}
            className="vekt-press ml-auto inline-flex min-h-11 items-center gap-2 rounded-full border border-hair px-4 text-[15px] font-semibold disabled:opacity-60"
          >
            <span aria-hidden="true" className={`inline-flex size-4 items-center justify-center rounded-[4px] ${status.done ? 'bg-indigo text-white' : 'border-2 border-fg-muted'}`}>
              {status.done && <RemixIcon name="check" className="size-3.5" />}
            </span>
            {status.label}
          </button>
        </div>
      </div>
    </article>
  );
}
