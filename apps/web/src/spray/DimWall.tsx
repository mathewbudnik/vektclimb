// Dims the photo everywhere but the lit holds, for any of the hold layers (SVG in photo pixels).
import { centroid, pointInPolygon, polygonAreaPx, type PhotoSize, type Pt } from '@vekt/shared';
import { useId } from 'react';
import { DIM_OPACITY } from './problemInk';

const attr = (points: readonly Pt[], photo: PhotoSize) => points.map((p) => `${(p[0] * photo.width).toFixed(1)},${(p[1] * photo.height).toFixed(1)}`).join(' ');

/** A hold sitting on a lit one without being lit itself is dimmed again, so only the chosen shapes are bright. */
export function DimWall({ photo, lit, rest = [] }: { photo: PhotoSize; lit: readonly (readonly Pt[])[]; rest?: readonly (readonly Pt[])[] }) {
  const maskId = `dim${useId().replace(/:/g, '')}`;
  const onTop = rest.filter((r) => {
    const c = centroid([...r], photo);
    const area = polygonAreaPx([...r], photo);
    return lit.some((l) => pointInPolygon(c, [...l], photo) && area < polygonAreaPx([...l], photo));
  });
  return (
    <>
      <defs>
        <mask id={maskId}>
          <rect width={photo.width} height={photo.height} fill="white" />
          {lit.map((points, i) => (
            <polygon key={i} data-dim-hole points={attr(points, photo)} fill="black" />
          ))}
          {onTop.map((points, i) => (
            <polygon key={i} data-dim-over points={attr(points, photo)} fill="white" />
          ))}
        </mask>
      </defs>
      <rect data-dim width={photo.width} height={photo.height} fill="black" fillOpacity={DIM_OPACITY} mask={`url(#${maskId})`} />
    </>
  );
}
