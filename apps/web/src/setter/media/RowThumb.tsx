// A small thumbnail at the start of a wall-list row when the climb has a photo. Every row on a set reads the one set
// list, so a wall of forty climbs makes one request. When any climb on the set has a photo, rows without one keep an
// empty square so the columns stay lined up.
//
// The row is a three-column grid (swatch, grade, text) that this slot sits in front of. The thumb is placed in an
// implicit column before the first one (`grid-column: span 1 / 1`, row 1), so the row's own columns don't shift.
import type { SetterClimb } from '@vekt/shared';
import { apiUrl } from '../../beta/useBeta';
import { useMediaEnabled, useSetMedia } from '../apiMedia';

type Props = { slug: string; climb: SetterClimb };

const cell = 'row-start-1 size-10 shrink-0 rounded-md [grid-column:span_1/1]';

export function RowThumb({ climb }: Props) {
  const on = useMediaEnabled();
  const media = useSetMedia(climb.setId, on);
  if (!on) return null;
  const photos = (media.data ?? []).filter((i) => i.kind === 'climb_photo');
  if (photos.length === 0) return null;
  const mine = photos.find((p) => p.climbId === climb.id);
  if (!mine) return <span aria-hidden="true" className={cell} />;
  return <img src={apiUrl(mine.url)} alt="" loading="lazy" className={`${cell} bg-tile object-cover`} />;
}
