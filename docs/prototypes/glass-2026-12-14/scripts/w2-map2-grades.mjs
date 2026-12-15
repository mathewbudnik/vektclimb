// w2-map2 item 4, the owner's "grades not appearing correctly when I'm zooming in": for each Silver Street structure, in the
// build (map-first map) and in the mock-up (/lab/halftone-map?v=r9), tap the structure's name, then wheel-zoom about the middle
// of its walls one step at a time, as a finger would close in. A still is taken at the first step that shows its own grade chips and two
// steps nearer (about the middle of the chips); each gets a line of checks: chips on screen, pairs that overlap, chips under 13 px tall, chips on a name or a
// count, and the camera zoom.
// usage: node w2-map2-grades.mjs <out dir> [png|jpg] [structure slugs, comma separated]    needs `vite` (dev) of this worktree on 5405
import fs from 'node:fs';
import { BASE, SST, context, launch, mock, sleep } from './w2-map2-lib.mjs';

const OUT = process.argv[2] ?? '/private/tmp/claude-501/s/093841890009/scratchpad/swarm/w2-map2/grades';
const FMT = process.argv[3] ?? 'png';
const ONLY = process.argv[4] ? new Set(process.argv[4].split(',')) : null;
/** Wheel steps past the first chips to the `near` still (env FURTHER, default 2). */
const FURTHER = Number(process.env.FURTHER ?? 2);
fs.mkdirSync(OUT, { recursive: true });
const STRUCTURES = ['Arch', 'Wave Wall', 'Hummingbird', 'Pearl', 'Geo', 'Comp Wall'];
/** Each structure's region in the fixture (its walls carry Plastic's own names, "Zone 4"...). */
const REGION = { Arch: 'sst-r4488', 'Wave Wall': 'sst-r4490', Hummingbird: 'sst-r4487', Pearl: 'sst-r4503', Geo: 'sst-r4507', 'Comp Wall': 'sst-r4500' };
const slug = (s) => s.toLowerCase().replace(/\s+/g, '-');
const lines = [];
const errors = [];

const SIDES = {
  build: { path: '/?mapfirst=1', name: (s) => `[data-zoom-structure="${s}"]`, marks: '[data-climbs-left] [data-mark]', names: '[data-wall-names] > div', counts: '[data-row-count], [data-zone-count]' },
  lab: { path: '/lab/halftone-map?v=r9', name: (s) => `[data-structure="${s}"]`, marks: '[data-marks] [data-mark]', names: '[data-structure], [data-zone-name]', counts: '[data-zone-count]' },
};

const look = (page, side, ids) =>
  page.evaluate(({ side, ids }) => {
    const box = (el) => { const b = el.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; };
    const on = (b) => b[2] > 0 && b[0] < innerWidth && b[3] > 90 && b[1] < innerHeight - 100;
    const vis = (el) => { for (let e = el; e; e = e.parentElement) if (getComputedStyle(e).opacity === '0') return false; return true; };
    const marks = [...document.querySelectorAll(side.marks)].filter(vis).map((m) => ({ t: m.textContent, b: box(m), wall: m.closest('[data-chip-wall]')?.getAttribute('data-chip-wall') })).filter((m) => on(m.b));
    const names = [...document.querySelectorAll(side.names)].map(box).filter(on);
    const counts = [...document.querySelectorAll(side.counts)].filter(vis).map(box).filter(on);
    const hit = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])) > 0.5;
    const pairs = [];
    for (let i = 0; i < marks.length; i++) for (let j = i + 1; j < marks.length; j++) if (hit(marks[i].b, marks[j].b)) pairs.push(`${marks[i].t}/${marks[j].t}`);
    const walls = ids.map((id) => document.querySelector(`[data-layer="base"] [data-walls] > [data-wall-id="${id}"]`)).filter(Boolean).map(box);
    const u = walls.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])], [Infinity, Infinity, -Infinity, -Infinity]);
    const base = document.querySelector('[data-layer="base"] > g[transform]')?.getAttribute('transform') ?? '';
    const stage = document.querySelector('[data-stage]')?.style.transform ?? '';
    return {
      own: marks.filter((m) => ids.includes(m.wall)).length,
      marks: marks.length,
      overlapping: pairs.length,
      pairs: pairs.slice(0, 6),
      under13px: marks.filter((m) => m.b[3] - m.b[1] < 13).length,
      onNames: marks.filter((m) => names.some((n) => hit(m.b, n))).length,
      onCounts: marks.filter((m) => counts.some((c) => hit(m.b, c))).length,
      // Closing in: about the middle of the walls until chips show, then about the middle of the chips (as a finger would).
      centre: marks.length
        ? [marks.reduce((n, m) => n + (m.b[0] + m.b[2]) / 2, 0) / marks.length, marks.reduce((n, m) => n + (m.b[1] + m.b[3]) / 2, 0) / marks.length]
        : [Math.min(370, Math.max(20, (u[0] + u[2]) / 2)), Math.min(740, Math.max(100, (u[1] + u[3]) / 2))],
      camera: `${base} ${stage}`.trim(),
    };
  }, { side, ids });

const browser = await launch('chromium', { gpu: true });
for (const s of STRUCTURES) {
  if (ONLY && !ONLY.has(slug(s))) continue;
  const ids = SST.walls.filter((w) => w.regionId === REGION[s]).map((w) => w.id);
  for (const [label, side] of Object.entries(SIDES)) {
    const ctx = await context(browser, { still: true });
    const page = await ctx.newPage();
    page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(`${label} ${s}: ${m.text()}`));
    page.on('pageerror', (e) => errors.push(`${label} ${s}: pageerror ${e}`));
    if (label === 'build') await mock(page, {});
    await page.goto(`${BASE}${side.path}`);
    await page.waitForSelector('[data-layer="base"] [data-walls] > [data-wall-id]');
    await page.evaluate(() => document.fonts.ready);
    await sleep(2200);
    const at = await page.evaluate((sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }, side.name(s));
    if (!at) { lines.push(`${label} ${s}: no name to tap`); await ctx.close(); continue; }
    await page.touchscreen.tap(...at);
    await sleep(1800);
    let first = -1;
    for (let step = 0; step <= 16; step++) {
      const g = await look(page, { marks: side.marks, names: side.names, counts: side.counts }, ids);
      if (first < 0 && g.own > 0) first = step;
      // Every step from the first chips to FURTHER steps nearer gets a line of checks; the first and the last a still too.
      const take = first >= 0 && step <= first + FURTHER;
      if (take) {
        const name = `${label}-${slug(s)}-${step === first ? 'first' : step === first + FURTHER ? 'near' : `step${step}`}`;
        if (step === first || step === first + FURTHER) await page.screenshot({ path: `${OUT}/${name}.${FMT}`, ...(FMT === 'jpg' ? { type: 'jpeg', quality: 82 } : {}) });
        const { centre, ...rest } = g;
        lines.push(`${name} (wheel steps ${step}): ${JSON.stringify(rest)}`);
        console.log(lines[lines.length - 1]);
      }
      if (first >= 0 && step >= first + FURTHER) break;
      await page.mouse.move(...g.centre);
      await page.mouse.wheel(0, -120);
      await sleep(900);
    }
    if (first < 0) lines.push(`${label} ${s}: no grade chips of its own after 16 wheel steps`);
    await ctx.close();
  }
}
await browser.close();
fs.writeFileSync(`${OUT}/checks.txt`, `${lines.join('\n')}\n${errors.length ? `errors:\n${errors.join('\n')}` : 'no console errors'}\n`);
console.log(errors.length ? errors : 'no console errors');
