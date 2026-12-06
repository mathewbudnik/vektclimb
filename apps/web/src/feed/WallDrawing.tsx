// The gym's floor plate and every wall in the iso view, framed on the walls a card is about, edge to edge on the tile
// (Strava pass). Walls in `inks` fill in that ink; walls in `outline` get a solid edge. Theme tokens only, so Light and Dark both read.
import { useQuery } from '@tanstack/react-query';
import type { GymPayload, GymSlug } from '@vekt/shared';
import { openingAngle } from '../map/camera';
import { floorOf, project } from '../map/geometry';
import { placeWall } from '../map/viewWalls';
import { fetchGym } from '../screens/Map';

type Props = {
  gym: GymSlug;
  wallIds: string[];
  inks: Record<string, string>;
  outline?: string[];
  whole?: boolean;
  height?: number;
};

export function WallDrawing({ gym, wallIds, inks, outline = [], whole = false, height = 150 }: Props) {
  const payload = useQuery({ queryKey: ['gym', gym], queryFn: () => fetchGym(gym), retry: 1 });
  if (!payload.data) return <div className="bg-tile" style={{ height }} aria-hidden="true" />;

  const angle = openingAngle(gym);
  const proj = project({ angle });
  const placed = payload.data.walls.map((wall) => ({ ...placeWall(wall, { angle }), wall }));
  const faces = (p: (typeof placed)[number]) => p.faces.filter((f) => !f.hidden);
  const plate = floorOf(payload.data as GymPayload);
  const plateQ = [proj(plate.x0, plate.y0, 0), proj(plate.x1, plate.y0, 0), proj(plate.x1, plate.y1, 0), proj(plate.x0, plate.y1, 0)];
  const picked = new Set(wallIds);
  const framePts = whole ? plateQ : placed.filter((p) => picked.has(p.wall.id)).flatMap((p) => faces(p).flatMap((f) => f.pts));
  if (framePts.length === 0) return <div className="bg-tile" style={{ height }} aria-hidden="true" />;

  const xs = framePts.map((p) => p[0]);
  const ys = framePts.map((p) => p[1]);
  const w = Math.max(...xs) - Math.min(...xs);
  const h = Math.max(...ys) - Math.min(...ys);
  const pad = Math.max(w, h) * (whole ? 0.03 : 0.18);
  const viewBox = [Math.min(...xs) - pad, Math.min(...ys) - pad, w + 2 * pad, h + 2 * pad].join(' ');
  const order = [...placed].sort((a, b) => a.wall.prism.depth - b.wall.prism.depth);

  return (
    <svg viewBox={viewBox} className="block w-full overflow-hidden bg-tile" style={{ height }} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <polygon points={plateQ.map(([x, y]) => `${x},${y}`).join(' ')} fill="var(--bg)" />
      {order.map((p) => {
        const ink = inks[p.wall.id];
        const marked = outline.includes(p.wall.id);
        const quiet = !whole && !picked.has(p.wall.id);
        return (
          <g key={p.wall.id} opacity={quiet ? 0.5 : 1}>
            {faces(p).map((f, i) => (
              <polygon
                key={i}
                points={f.pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}
                fill={ink ?? (f.cap ? 'var(--hair)' : 'var(--hair-strong)')}
                fillOpacity={ink && !f.cap ? 0.6 + 0.4 * f.shade : 1}
                stroke={marked ? 'var(--fg)' : 'var(--bg)'}
                strokeWidth={marked ? 1.4 : 0.9}
                strokeLinejoin="round"
              />
            ))}
          </g>
        );
      })}
    </svg>
  );
}
