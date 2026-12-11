// The cut-out of the wall photo on a problem card: the photo cropped to the problem's holds, with the marks drawn over it.
// `url` is null until the card is near the screen, so a long list decodes only what is close.
import { gradeLabelOf, type PhotoSize, type Pt, type SprayProblemCard } from '@vekt/shared';
import { decodeCardHolds } from '@vekt/shared';
import { thumbBox, THUMB_H, THUMB_W } from './cardThumb';
import { ProblemLayer, type ProblemHold } from './ProblemLayer';

const BOX = 'grid shrink-0 place-items-center rounded-md bg-tile text-[13px] font-medium text-fg-muted';

export function ProblemThumb({ card, holds, photo, url }: { card: SprayProblemCard; holds: Map<string, Pt[]>; photo: PhotoSize; url: string | null }) {
  const marks: ProblemHold[] = [];
  for (const { h, r } of decodeCardHolds(card.holds)) {
    const points = holds.get(h);
    if (points) marks.push({ id: h, role: r, points: points as Pt[], removed: false });
  }
  const box = url ? thumbBox(marks.map((m) => m.points), photo) : null;
  if (!url || !box)
    return (
      <div aria-hidden="true" className={BOX} style={{ width: THUMB_W, height: THUMB_H }}>
        {gradeLabelOf(card.grade, 'boulder')}
      </div>
    );
  return (
    <svg aria-hidden="true" viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`} width={THUMB_W} height={THUMB_H} className="shrink-0 overflow-hidden rounded-md bg-tile">
      <image href={url} width={photo.width} height={photo.height} />
      <ProblemLayer holds={marks} photo={photo} k={THUMB_W / box.width} dim chosen={null} />
    </svg>
  );
}
