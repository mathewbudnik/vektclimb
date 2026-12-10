// Dragging a climb's dot along its wall (the Location picker's map): where the dot lands. Pure, in gym-map plan units.
type Pt = [number, number];

const round1 = (n: number) => Math.round(n * 10) / 10 + 0;

/** The nearest point on the wall's line to `p`, rounded to 0.1 like a tapped spot. An empty line leaves `p` as it is. */
export function snapToLine(line: Pt[], p: Pt): Pt {
  if (line.length === 0) return p;
  let best: Pt = line[0]!;
  let bestGap = Infinity;
  for (let i = 0; i < Math.max(1, line.length - 1); i++) {
    const a = line[i]!;
    const b = line[i + 1] ?? a;
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
    const q: Pt = [a[0] + dx * t, a[1] + dy * t];
    const gap = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (gap < bestGap) {
      bestGap = gap;
      best = q;
    }
  }
  return [round1(best[0]), round1(best[1])];
}
