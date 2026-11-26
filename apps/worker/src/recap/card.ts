// The NEW SET recap card: a 1080x1920 risograph print, two inks (vermilion, cobalt) overprinted on paper
// (spec §4.4, §8). Dither is Bayer 4x4 tiles in SVG <pattern>s; type is condensed by forcing glyph widths
// with textLength, so the card looks the same wherever it is rendered (no fonts are embedded).
// Pure string in, string out: no I/O.

const W = 1080;
const H = 1920;
const PAPER = '#F4F3EE';
const INK = '#141414';
const VERMILION = '#F15060'; // the --vermilion token (red)
const COBALT = '#6F00FF'; // the --cobalt token (indigo)
const CELL = 8; // dither cell in px; one tile is 4 x 4 cells
const DISPLAY = "'Archivo Narrow','Arial Narrow','Helvetica Neue Condensed','Helvetica Neue',Arial,sans-serif";
const MULTIPLY = 'mix-blend-mode:multiply';
const MONO = "'IBM Plex Mono','SF Mono',Menlo,Consolas,monospace";

const BAYER_4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

export type RecapData = {
  user: string;
  wall: string;
  tier: 'BASE' | 'CORE' | 'PRIME' | 'APEX';
  /** 0..1: this player's share of the layer when the set ended. */
  heldPct: number;
  xp: number;
  champion: boolean;
  /** Epoch ms. */
  setStart: number;
  setEnd: number;
};

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** One Bayer tile with `level` of 16 cells lit, in the given ink. */
function tile(id: string, ink: string, level: number): string {
  const rects: string[] = [];
  BAYER_4.forEach((row, y) =>
    row.forEach((v, x) => {
      if (v < level) rects.push(`<rect x="${x * CELL}" y="${y * CELL}" width="${CELL}" height="${CELL}"/>`);
    }),
  );
  return `<pattern id="${id}" width="${4 * CELL}" height="${4 * CELL}" patternUnits="userSpaceOnUse" shape-rendering="crispEdges"><g fill="${ink}">${rects.join('')}</g></pattern>`;
}

const fmtDate = (ms: number) =>
  new Date(ms).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' }).toUpperCase();
const fmtYear = (ms: number) => new Date(ms).getUTCFullYear();

/** Registration mark: ring, cross. Printed in ink on top, as on a proof sheet. */
const reg = (x: number, y: number) =>
  `<g stroke="${INK}" stroke-width="2" fill="none"><circle cx="${x}" cy="${y}" r="14"/><path d="M${x - 24} ${y}H${x + 24}M${x} ${y - 24}V${y + 24}"/></g>`;

export function renderRecapCard(d: RecapData): string {
  const wall = d.wall.toUpperCase().slice(0, 22) || '—';
  const held = Math.round(clamp(d.heldPct, 0, 1) * 100);
  const heldLevel = Math.round(clamp(d.heldPct, 0, 1) * 15);
  const xp = Math.max(0, Math.round(d.xp)).toLocaleString('en-US');
  const dates = `${fmtDate(d.setStart)} – ${fmtDate(d.setEnd)} ${fmtYear(d.setEnd)}`;

  // Wall name: one line, as large as fits in the 936 px measure.
  const n = Array.from(wall).length;
  const nameSize = Math.min(300, Math.floor(936 / (n * 0.46)));
  const nameLen = Math.min(936, Math.round(n * 0.46 * nameSize));

  const xpText = `+${xp} XP`;
  const xpSize = 150;
  const xpLen = Math.min(936, Math.round(Array.from(xpText).length * 0.46 * xpSize));
  const heldText = `${held}%`;
  const heldSize = 300;
  const heldLen = Math.round(Array.from(heldText).length * 0.46 * heldSize);

  const cx = 540;
  const cy = 940;
  const r = 320;
  // Cobalt ramp: ten bands, lightest at the top, densest at the bottom.
  const bands = Array.from({ length: 10 }, (_, i) => {
    const y = cy - r + (i * 2 * r) / 10;
    return `<rect x="${cx - r}" y="${y}" width="${2 * r}" height="${(2 * r) / 10 + 1}" fill="url(#c${i + 4})"/>`;
  }).join('');

  const patterns = [
    ...Array.from({ length: 10 }, (_, i) => tile(`c${i + 4}`, COBALT, i + 4)),
    tile('v', VERMILION, Math.max(1, heldLevel)),
    tile('vs', VERMILION, 16),
  ].join('');

  const stamp = d.champion
    ? `<g transform="rotate(-9 800 640)">
         <rect x="610" y="590" width="380" height="104" fill="${PAPER}" stroke="${VERMILION}" stroke-width="8"/>
         <text x="800" y="663" text-anchor="middle" font-family="${DISPLAY}" font-weight="800" font-size="62" textLength="320" lengthAdjust="spacingAndGlyphs" fill="${VERMILION}">SET CHAMPION</text>
       </g>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(`NEW SET recap, ${wall}`)}">
<defs>${patterns}<clipPath id="disc"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath><clipPath id="disc2"><circle cx="${cx - 26}" cy="${cy + 18}" r="${r}"/></clipPath></defs>
<rect width="${W}" height="${H}" fill="${PAPER}"/>

<g id="plate-cobalt">
    <g clip-path="url(#disc)" style="${MULTIPLY}">${bands}</g>
    <text x="72" y="430" font-family="${DISPLAY}" font-weight="900" font-size="${nameSize}" textLength="${nameLen}" lengthAdjust="spacingAndGlyphs" fill="${COBALT}" style="${MULTIPLY}">${esc(wall)}</text>
    <text x="72" y="1790" font-family="${DISPLAY}" font-weight="900" font-size="${xpSize}" textLength="${xpLen}" lengthAdjust="spacingAndGlyphs" fill="${COBALT}" style="${MULTIPLY}">${esc(xpText)}</text>
  </g>
  <g id="plate-vermilion">
    <g clip-path="url(#disc2)" style="${MULTIPLY}"><rect x="${cx - r - 26}" y="${cy - r + 18}" width="${2 * r}" height="${2 * r}" fill="url(#v)"/></g>
    <text x="78" y="424" font-family="${DISPLAY}" font-weight="900" font-size="${nameSize}" textLength="${nameLen}" lengthAdjust="spacingAndGlyphs" fill="${VERMILION}" style="${MULTIPLY}">${esc(wall)}</text>
    <rect x="72" y="1400" width="236" height="84" fill="${VERMILION}" style="${MULTIPLY}"/>
    <text x="1008" y="1620" text-anchor="end" font-family="${DISPLAY}" font-weight="900" font-size="${heldSize}" textLength="${heldLen}" lengthAdjust="spacingAndGlyphs" fill="${VERMILION}" style="${MULTIPLY}">${heldText}</text>
  </g>

<text x="90" y="1460" font-family="${DISPLAY}" font-weight="800" font-size="64" textLength="200" lengthAdjust="spacingAndGlyphs" fill="${PAPER}">${d.tier}</text>
${stamp}

<g font-family="${MONO}" font-size="26" letter-spacing="3" fill="${INK}">
  <text x="72" y="104">VEKT // SST</text>
  <text x="1008" y="104" text-anchor="end">NEW SET</text>
  <text x="72" y="196" font-size="22" letter-spacing="4">SET BANKED // ${esc(dates)}</text>
  <text x="1008" y="1352" text-anchor="end" font-size="24">${d.tier} // HELD</text>
  <text x="72" y="1646" font-size="24">XP BANKED // LEVEL NEVER RESETS</text>
  <text x="72" y="1868">${esc(d.user.toUpperCase().slice(0, 28))}</text>
  <text x="1008" y="1868" text-anchor="end" font-size="20">PLATE 1 COBALT / PLATE 2 VERMILION</text>
</g>
<path d="M72 130H1008M72 1668H1008M72 1832H1008" stroke="${INK}" stroke-width="2"/>
${reg(36, 36)}${reg(1044, 36)}${reg(36, 1884)}${reg(1044, 1884)}
</svg>`;
}
