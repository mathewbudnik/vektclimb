// Setting day, round 3 (owner 2026-12-15, second verdict): the flow follows the crew's real day, not three tabs.
// Today's walls are picked, each wall is cut into one section per setter, you tap a section to take it, your four grades
// come from the whiteboard (the gym's curve), you pick colours, mark boulders finished, and each wall is published on its
// own in its wall colour. Three ways to do the grade-and-colour part: A whiteboard row, B dealt four, C drag the boulder.
{
const W = WALLS, byId = Object.fromEntries(W.map((w) => [w.id, w])), byName = Object.fromEntries(W.map((w) => [w.name, w.id]));
const hash = location.hash.slice(1), DIR = (hash.match(/^[abc]/) || ['b'])[0], PHASE = hash.includes('plan') ? 'plan' : hash.includes('end') ? 'end' : 'day';
// ---- each wall's line: the foot of its faces at half height, joined where they touch, left to right ----
const PATH = {}, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
for (const w of W) {
  const segs = w.faces.map(([d]) => { const n = d.match(/-?\d+(\.\d+)?/g).map(Number); return [[n[0], n[1] - 20], [n[2], n[3] - 20]]; }).filter(([a, b]) => dist(a, b) > 10);
  const runs = [], left = segs.slice();
  while (left.length) {
    const run = left.shift().slice(); let grew = true;
    while (grew) { grew = false; for (let i = 0; i < left.length; i++) { const [a, b] = left[i];
      if (dist(a, run[run.length - 1]) < 3) run.push(b); else if (dist(b, run[run.length - 1]) < 3) run.push(a); else if (dist(b, run[0]) < 3) run.unshift(a); else if (dist(a, run[0]) < 3) run.unshift(b); else continue;
      left.splice(i, 1); grew = true; break; } }
    if (run[0][0] > run[run.length - 1][0]) run.reverse();
    const cum = [0]; for (let i = 1; i < run.length; i++) cum.push(cum[i - 1] + dist(run[i], run[i - 1]));
    runs.push({ pts: run, cum, L: cum[cum.length - 1] });
  }
  runs.sort((a, b) => Math.min(...a.pts.map((q) => q[0])) - Math.min(...b.pts.map((q) => q[0])));
  PATH[w.id] = { runs, L: runs.reduce((a, r) => a + r.L, 0), bb: w.bb, mid: [(w.bb[0] + w.bb[2]) / 2, (w.bb[1] + w.bb[3]) / 2] };
}
function at(id, t) {
  let d = t * PATH[id].L; const rs = PATH[id].runs; let r = rs[0];
  let ri = 0; for (r of rs) { if (d <= r.L) break; d -= r.L; ri++; } ri = Math.min(ri, rs.length - 1);
  let i = 1; while (i < r.cum.length - 1 && r.cum[i] < d) i++;
  const a = r.pts[i - 1], b = r.pts[i], seg = r.cum[i] - r.cum[i - 1] || 1, f = Math.min(1, Math.max(0, (d - r.cum[i - 1]) / seg));
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, ri];
}
// a run that sits in front of an earlier one on screen (the two faces of a U) gets its own row below it
for (const id in PATH) { const rs = PATH[id].runs, xr = rs.map((r) => [Math.min(...r.pts.map((q) => q[0])), Math.max(...r.pts.map((q) => q[0]))]); PATH[id].level = xr.map(([a, b], i) => xr.slice(0, i).filter(([c, d]) => Math.min(b, d) - Math.max(a, c) > 4).length); }
// wall colours: packages/shared/src/wallTable.ts WALL_ACCENTS (turquoise, sky, pearl); text on a filled tile ON_ACCENT
const FAM = { t: { m: '#79C1B4', top: '#579388', soft: '#80A8A0' }, s: { m: '#7FBAD9', top: '#5D8DA7', soft: '#83A4B6' }, p: { m: '#DBD7D2', top: '#ADAAA6', soft: '#BAB7B3' } };
const ON_ACCENT = '#101113';
const C = { red: '#E5484D', orange: '#F2620F', yellow: '#F7E23B', pink: '#F27FB8', blue: '#3E8BF0', green: '#35C27A', purple: '#9B6BFF', black: '#1B1B1F', white: '#F2F2F3' };
const ORDER = ['red', 'orange', 'yellow', 'pink', 'blue', 'green', 'purple', 'black', 'white'];
const WARM = ['red', 'orange', 'yellow', 'pink'], COOL = ['blue', 'green', 'purple', 'black', 'white'];
const GR = Array.from({ length: 14 }, (_, i) => 'V' + i);
const WT = [6, 10, 13, 14, 13, 11, 9, 7, 5, 3, 2, 1, 0.45, 0.15]; // the gym's curve, V0 to V13
const S = [['You', 'MB'], ['Juliana Reyes', 'JR'], ['Dev Kapoor', 'DK'], ['Ana Lima', 'AL'], ['Tom Saito', 'TS'], ['Mia Park', 'MP'], ['Cole Nash', 'CN'], ['Rae Brooks', 'RB']];
const AGE = { 'Hummingbird 9': 7, 'Hummingbird 10': 7, 'Comp Wall 16': 6, 'Hummingbird 11': 5, 'Arch 2': 5, 'Wave Wall 4': 5, 'Comp Wall 15': 4, 'Geo 21': 4, 'Hummingbird 7': 3, 'Arch 3': 3 };
const ageOf = (id) => AGE[byId[id].name] ?? 1 + (byId[id].n % 3);
const num = (id) => (byId[id].name.match(/(\d+)$/) || [, byId[id].name[0]])[1];
const cap1 = (s) => s[0].toUpperCase() + s.slice(1);
const darkInk = (c) => c === 'black' || c === 'purple' || c === 'blue' || c === 'red';
const fam = (id) => FAM[byId[id].f];

// ---- the gym ----
let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const TOTAL = W.reduce((n, w) => n + w.pins.length, 0);
const TARGET = (() => { const sum = WT.reduce((a, b) => a + b), raw = WT.map((v) => (v / sum) * TOTAL), t = raw.map(Math.floor); const left = TOTAL - t.reduce((a, b) => a + b, 0); raw.map((v, i) => [v - t[i], i]).sort((a, b) => b[0] - a[0]).slice(0, left).forEach(([, i]) => t[i]++); return t; })();
let Z = {}, st = {}, bornT;
function fresh() {
  seed = 11;
  const g = TARGET.flatMap((n, gr) => Array(n).fill(gr)); for (let i = g.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [g[i], g[j]] = [g[j], g[i]]; }
  let k = 0; Z = {};
  for (const w of W) { const n = w.pins.length; Z[w.id] = { state: 'live', old: w.pins.map((_, i) => ({ g: g[k++], c: (i % 2 ? COOL : WARM)[Math.floor(rnd() * 3)], t: (i + 0.5) / n })), spots: [], secs: [] }; }
  st = { phase: 'plan', focus: null, sel: null, pick: new Set(), swap: null, toast: '', bubble: null, hint: true };
  suggest();
}
function suggest() { st.pick = new Set(); let n = 0; for (const w of [...W].sort((a, b) => ageOf(b.id) - ageOf(a.id))) { if (n >= 32) break; st.pick.add(w.id); n += w.pins.length; } }
const spot = (sec, t) => ({ sec, g: null, c: null, done: false, t });
// strip a wall and cut it evenly into sections of about four, one per setter
function open(id) {
  const n = Z[id].old.length, k = Math.max(1, Math.round(n / 4)), base = Math.floor(n / k), extra = n % k;
  Z[id].state = 'today'; Z[id].old = []; Z[id].secs = []; Z[id].spots = [];
  let i = 0; for (let s = 0; s < k; s++) { const m = base + (s < extra ? 1 : 0); Z[id].secs.push({ o: null }); for (let j = 0; j < m; j++, i++) Z[id].spots.push(spot(s, (i + 0.5) / n)); }
}
const today = () => W.map((w) => w.id).filter((id) => Z[id].state === 'today');
const all = () => today().flatMap((w) => Z[w].spots.map((s, i) => ({ w, i, s })));
const secSpots = (id, s) => Z[id].spots.map((q, i) => [q, i]).filter(([q]) => q.sec === s);
function bank() {
  const liveOld = Array(14).fill(0), set = Array(14).fill(0);
  for (const z of Object.values(Z)) z.old.forEach((o) => liveOld[o.g]++);
  for (const { s } of all()) if (s.g != null) set[s.g]++;
  const plan = TARGET.map((t, g) => Math.max(0, t - liveOld[g]));
  return { plan, set, left: plan.map((p, g) => Math.max(0, p - set[g])), over: plan.map((p, g) => Math.max(0, set[g] - p)) };
}
const sum = (a) => a.reduce((x, y) => x + y, 0);
const shortest = (b) => b.left.reduce((best, v, g) => (v > b.left[best] ? g : best), 0);
// deal: four grades spread across what the whiteboard still needs (2/4/6/8, not 0-3), colours alternating warm and cool
function deal(id, s, colours = true) {
  const sp = secSpots(id, s), b = bank(), need = b.left.flatMap((n, g) => Array(n).fill(g));
  const pool = need.length >= sp.length ? need : [...need, ...Array(sp.length - need.length).fill(shortest(b))];
  const gs = sp.map((_, j) => pool[Math.min(pool.length - 1, Math.round(((j + 1) * pool.length) / (sp.length + 1) - 0.5))]);
  const used = new Set();
  sp.forEach(([q, i], j) => {
    q.g = gs[j]; if (!colours) return;
    const leftC = Z[id].spots[i - 1]?.c, rightC = Z[id].spots[i + 1]?.c, warmLeft = (leftC ? WARM.includes(leftC) : j % 2 === 1) || (rightC && WARM.includes(rightC));
    const fromSet = (warmLeft ? COOL.slice(0, 3) : WARM).filter((c) => !used.has(c));
    q.c = fromSet[Math.floor(rnd() * fromSet.length)] ?? 'black'; used.add(q.c);
  });
}
function claim(id, s, who) { Z[id].secs[s].o = who; if (who === 0) st.last = { w: id, s }; if (who === 0) { st.born = id; clearTimeout(bornT); bornT = setTimeout(() => (st.born = null), 900); } if (who !== 0) deal(id, s); else if (DIR === 'b') deal(id, s, false); }
function startDay() {
  [...st.pick].forEach(open); st.pick = new Set(); st.phase = 'day';
  // the crew gets in: five setters have taken a section each; a couple have finished boulders already
  const secs = today().flatMap((id) => Z[id].secs.map((_, s) => [id, s]));
  [0, 2, 3, 5, 7].forEach((k, j) => secs[k] && claim(secs[k][0], secs[k][1], j + 1));
  for (const { s } of all()) if (s.g != null && rnd() < 0.25) s.done = true;
}
function jumpToEnd() {
  if (st.phase === 'plan') startDay();
  const h10 = byName['Hummingbird 10']; if (!Z[h10].secs.some((x) => x.o === 0)) { const s0 = Z[h10].secs.findIndex((x) => x.o == null); if (s0 >= 0) { Z[h10].secs[s0].o = 0; deal(h10, s0); } }
  let who = 6; for (const id of today()) Z[id].secs.forEach((sec, s) => { if (sec.o == null) { claim(id, s, who); who = who === 7 ? 1 : who + 1; } });
  for (const { s } of all()) { if (s.g == null) { s.g = shortest(bank()); s.c = s.c ?? 'purple'; } if (s.c == null) s.c = 'blue'; s.done = true; }
  Z[h10].spots.slice(4, 6).forEach((q) => (q.done = false));
}

// ---- geometry ----
const phone = document.getElementById('phone');
let cur = null, vb = null, userVB = null, viewKey = '';
function layout(id) {
  const z = Z[id], list = z.state === 'today' ? z.spots.map((q, i) => ({ ...q, i })) : z.old.map((o) => ({ ...o, old: true }));
  const P = list.map((m, j) => at(id, (j + 0.5) / list.length));
  return { list, P };
}
// Boulders sit one after another along the wall, in one row, with real space between them (owner 2026-12-15: no
// diagonal stacking). The front face of a U gets its own line, because it is a different face of the wall.
// The biggest chip (px) that leaves a third of a chip between neighbours at zoom k:
function chips(id, k) {
  const base = layout(id).P, lv = PATH[id].level;
  const place = (w) => base.map((q) => [q[0], q[1] + lv[q[2]] * (w * k * 0.68 + 6 * k)]);
  const clear = (Q, w) => { const hw = w * 0.66 * k, hh = (w * 0.34 + 3) * k; for (let i = 0; i < Q.length; i++) for (let j = i + 1; j < Q.length; j++) if (Math.abs(Q[i][0] - Q[j][0]) < 2 * hw && Math.abs(Q[i][1] - Q[j][1]) < 2 * hh) return false; return true; };
  let w = 30; while (w > 12 && !clear(place(w), w)) w -= 0.5; return { w, P: place(w) };
}
// Frame the wall so every grade is readable. A long wall that can't fit at a readable size opens on your section
// (or the start of the wall) and you drag the map along it.
function fitFocus(T, B) {
  const id = st.focus, pw = phone.clientWidth, ph = phone.clientHeight, avail = Math.max(120, ph - T - B), M = 16;
  const at2 = (s) => { const c = chips(id, s), h = (c.w * 0.34 + 22) * s, w = (c.w / 2 + 6) * s, xs = c.P.map((q) => q[0]), ys = c.P.map((q) => q[1]); return { c, bb: [Math.min(...xs) - w, Math.min(...ys) - h, Math.max(...xs) + w, Math.max(...ys) + h] }; };
  const need = (bb) => Math.max((bb[2] - bb[0]) / (pw - 2 * M), (bb[3] - bb[1]) / (avail - 2 * M));
  let s = need(PATH[id].bb) * 1.02; for (let i = 0; i < 8; i++) { const n = need(at2(s).bb); if (n > s) s = n * 1.01; else break; }
  for (let z = s * 0.95; z > s * 0.4; z *= 0.95) { if (at2(s).c.w >= 28) break; if (need(at2(z).bb) > z) break; s = z; }
  let r = at2(s), cx = (r.bb[0] + r.bb[2]) / 2;
  if (r.c.w < 24) {
    const s0 = s; while (s > s0 * 0.25 && chips(id, s).w < 24) s *= 0.96; r = at2(s);
    const z = Z[id], mine = z.spots.map((q, i) => (z.secs[q.sec]?.o === 0 ? i : -1)).filter((i) => i >= 0), last = st.last && st.last.w === id && z.secs[st.last.s].o === 0 ? z.spots.map((q, i) => (q.sec === st.last.s ? i : -1)).filter((i) => i >= 0) : null,
      on = st.sel && st.sel.w === id ? [st.sel.i] : last ?? (mine.length ? mine : [0, 1, 2, 3].filter((i) => i < r.c.P.length));
    cx = on.reduce((a, i) => a + r.c.P[i][0], 0) / on.length;
    const half = (pw * s) / 2 - M * s; cx = Math.max(r.bb[0] + half, Math.min(r.bb[2] - half, cx));
  }
  const cy = (r.bb[1] + r.bb[3]) / 2;
  return [cx - (pw * s) / 2, cy - (T + avail / 2) * s, pw * s, ph * s];
}
function fit(b, T, B) {
  const pw = phone.clientWidth, ph = phone.clientHeight, P = 26;
  let [x0, y0, x1, y1] = b; if (x1 - x0 < 260) { const c = (x0 + x1) / 2; x0 = c - 130; x1 = c + 130; }
  const avail = Math.max(120, ph - T - B), s = Math.max((x1 - x0) / (pw - 2 * P), (y1 - y0) / (avail - 2 * P));
  return [(x0 + x1) / 2 - (pw * s) / 2, (y0 + y1) / 2 - (T + avail / 2) * s, pw * s, ph * s];
}
function box() {
  const day = W.map((w) => w.id).filter((id) => Z[id].state === 'today' || Z[id].up), ids = st.phase === 'plan' || !day.length ? W.map((w) => w.id) : day;
  return ids.reduce((b, id) => { const q = byId[id].bb; return [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[2]), Math.max(b[3], q[3])]; }, [1e9, 1e9, -1e9, -1e9]);
}
const unitsPerPx = () => { const v = cur ?? vb; return Math.max(v[2] / phone.clientWidth, v[3] / phone.clientHeight); };
function toPx(x, y) { const v = cur ?? vb, k = unitsPerPx(), pw = phone.clientWidth, ph = phone.clientHeight; return [(x - v[0]) / k + (pw - v[2] / k) / 2, (y - v[1]) / k + (ph - v[3] / k) / 2]; }

// ---- the map ----
function mapSVG() {
  const k = unitsPerPx(), f = st.focus;
  let s = `<svg class="map" id="map" viewBox="${(cur ?? vb).join(' ')}" preserveAspectRatio="xMidYMid meet">`;
  for (const w of [...W].sort((a, b) => a.bb[3] - b.bb[3])) {
    const picked = st.phase === 'plan' && st.pick.has(w.id), on = f === w.id, lit = st.phase === 'plan' ? picked : Z[w.id].state === 'today';
    const op = f ? (on ? 1 : 0.22) : lit ? 1 : 0.38, fc = FAM[w.f];
    s += `<g opacity="${op}" data-wall="${w.id}" style="cursor:pointer;transition:opacity .3s">`;
    for (const [d, sh] of w.faces) s += `<path d="${d}" fill="hsl(240 4% ${(lit || on ? 24 : 17) + sh * 16}%)" stroke="#0e0e10" stroke-width="${0.6 * k}"/>`;
    s += `<path d="${w.cap}" fill="none" stroke="transparent" stroke-width="${16 * k}" stroke-linejoin="round"/>`;
    s += `<path d="${w.cap}" fill="${lit || on ? fc.m : '#2b2b31'}" stroke="${lit || on ? fc.m : fc.top}" stroke-width="${1.6 * k}" stroke-linejoin="round"/></g>`;
  }
  if (f) s += marks(f);
  return s + '</svg>';
}
function marks(id) {
  const z = Z[id], k = unitsPerPx(), { list } = layout(id), c = chips(id, k), P = c.P, wpx = c.w, cw = wpx * k, ch = cw * 0.68, rx = cw * 0.24, text = wpx >= 19, fs = (wpx < 26 ? 10.5 : 12) * k;
  let s = '', labels = '';
  if (z.state !== 'today') { list.forEach((m, j) => { const [x, y] = P[j]; s += `<g opacity=".5"><rect x="${x - cw / 2}" y="${y - ch / 2}" width="${cw}" height="${ch}" rx="${rx}" fill="${C[m.c]}"/>${text ? `<text x="${x}" y="${y + fs * 0.36}" text-anchor="middle" font-size="${fs}" font-weight="600" fill="${darkInk(m.c) ? '#fff' : '#16141c'}">${GR[m.g]}</text>` : ''}</g>`; }); return s; }
  const top = Math.min(...P.map((q) => q[1])) - ch / 2, bot = Math.max(...P.map((q) => q[1])) + ch / 2;
  // sections: a quiet divider between them and one label each below the wall (who, or Open)
  z.secs.forEach((sec, si) => {
    const js = z.spots.map((q, i) => (q.sec === si ? i : -1)).filter((i) => i >= 0), x0 = P[js[0]][0], x1 = P[js[js.length - 1]][0];
    if (si > 0) { const xp = (P[js[0] - 1][0] + x0) / 2; s += `<line x1="${xp}" y1="${top - 4 * k}" x2="${xp}" y2="${bot + 4 * k}" stroke="rgb(255 255 255 / .28)" stroke-width="${1.2 * k}" stroke-dasharray="${2 * k} ${2.5 * k}"/>`; }
    const mine = sec.o === 0, lbl = sec.o == null ? 'Open' : mine ? 'You' : S[sec.o][1], lw = (sec.o == null ? 44 : mine ? 38 : 32) * k, lh = 20 * k, lx = (x0 + x1) / 2, ly = bot + 16 * k;
    labels += `<g data-sec="${id}:${si}" style="cursor:pointer"><rect x="${lx - lw / 2}" y="${ly - lh / 2}" width="${lw}" height="${lh}" rx="${lh / 2}" fill="${mine ? '#f2f2f3' : sec.o == null ? 'none' : 'rgb(255 255 255 / .14)'}" stroke="${sec.o == null ? 'rgb(255 255 255 / .55)' : 'none'}" stroke-width="${1.1 * k}" ${sec.o == null ? `stroke-dasharray="${2.5 * k} ${2 * k}"` : ''}/><text x="${lx}" y="${ly + 4 * k}" text-anchor="middle" font-size="${11.5 * k}" font-weight="600" fill="${mine ? '#121214' : '#e8e7ec'}">${lbl}</text></g>`;
  });
  list.forEach((m, j) => {
    const [x, y] = P[j], q = z.spots[m.i], sec = z.secs[q.sec], mine = sec.o === 0, sel = st.sel && st.sel.w === id && st.sel.i === m.i, swp = st.swap && st.swap.w === id && st.swap.i === m.i;
    const fill = q.c ? C[q.c] : q.g != null ? '#d9d8de' : sec.o == null ? 'none' : 'rgb(255 255 255 / .16)';
    const stroke = sec.o == null ? 'rgb(255 255 255 / .55)' : q.c === 'black' ? 'rgb(255 255 255 / .6)' : 'none';
    s += `<g class="mk ${sel ? 'sel' : ''} ${swp ? 'swp' : ''} ${st.born === id && sec.o === 0 ? 'born' : ''} ${st.dragging === m.i && st.focus === id ? 'drag' : ''}" data-spot="${id}:${m.i}" ${mine ? 'data-mine' : ''} style="cursor:pointer;animation-delay:${(m.i % 6) * 70}ms"><rect x="${x - cw / 2 - 6 * k}" y="${y - ch / 2 - 8 * k}" width="${cw + 12 * k}" height="${ch + 16 * k}" fill="transparent"/>`;
    if (mine || sel || swp) s += `<rect x="${x - cw / 2 - 2.2 * k}" y="${y - ch / 2 - 2.2 * k}" width="${cw + 4.4 * k}" height="${ch + 4.4 * k}" rx="${rx + 2.2 * k}" fill="none" stroke="${swp ? '#ffb020' : sel ? '#fff' : 'rgb(255 255 255 / .5)'}" stroke-width="${(sel || swp ? 2.4 : 1.2) * k}" ${swp ? `stroke-dasharray="${3 * k} ${2 * k}"` : ''}/>`;
    s += `<rect class="face" x="${x - cw / 2}" y="${y - ch / 2}" width="${cw}" height="${ch}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${1.2 * k}" ${sec.o == null ? `stroke-dasharray="${2.5 * k} ${2 * k}"` : ''}/>`;
    if (q.g != null && text) s += `<text x="${x}" y="${y + fs * 0.36}" text-anchor="middle" font-size="${fs}" font-weight="600" fill="${q.c && darkInk(q.c) ? '#fff' : '#16141c'}">${GR[q.g]}</text>`;
    if (q.done) { const r = Math.min(5.5, wpx * 0.19) * k, tx = x + cw / 2 - r * 0.3, ty = y - ch / 2 + r * 0.3, u = r / 5.5; s += `<circle cx="${tx}" cy="${ty}" r="${r}" fill="#f2f2f3" stroke="#121214" stroke-width="${k}"/><path d="M${tx - 2.6 * u} ${ty}l${1.8 * u} ${1.8 * u} ${3.2 * u} -${3.4 * u}" fill="none" stroke="#121214" stroke-width="${1.5 * u}" stroke-linecap="round"/>`; }
    s += '</g>';
  });
  return s + labels; // labels on top, so tapping "You" never lands on a boulder's tap area
}

// ---- the glass on top ----
function topBar() {
  if (st.focus) {
    const z = Z[st.focus], n = z.spots.length, done = z.spots.filter((q) => q.done).length, openS = z.secs.filter((x) => x.o == null).length;
    const sub = z.state !== 'today' ? (z.up ? 'up today' : `up ${ageOf(st.focus)} weeks`) : openS ? `${openS} section${openS > 1 ? 's' : ''} open` : `${done} of ${n} finished`;
    return `<button class="gl back" data-back aria-label="Back to the gym"><span>‹ ${byId[st.focus].name}</span><small>${sub}</small></button>`;
  }
  if (st.phase === 'plan') return `<p class="head">Today’s walls<small>Oldest first, enough for 8 setters</small></p>`;
  const b = bank(), need = sum(b.left), over = sum(b.over);
  const up = W.filter((w) => Z[w.id].up).length;
  return `<p class="head">Today · ${today().length + up} walls${up ? ` · ${up} up` : ''}<small>${need} still needed${over ? ` · <span class="amb">${over} over plan</span>` : ''}</small></p>`;
}
const ready = (id) => Z[id].state === 'today' && Z[id].spots.every((q) => q.g != null && q.c && q.done);
function bottom() {
  if (st.phase === 'plan') {
    const n = [...st.pick].reduce((a, id) => a + Z[id].old.length, 0);
    return `<p class="cap" style="bottom:76px">Tap a wall to add or take it off.</p>${st.pick.size ? `<button class="tile main start" style="bottom:16px" data-start>Start the day · ${st.pick.size} walls · ${n} climbs</button>` : ''}`;
  }
  if (!st.focus) return `<p class="cap" style="bottom:22px">${today().some((id) => Z[id].secs.some((x) => x.o === 0)) ? 'Tap a wall to open it.' : 'Tap a wall, then an open section to take it.'}</p>`;
  const id = st.focus, z = Z[id];
  if (z.state !== 'today') return '';
  if (ready(id) && !st.sel) { const fc = fam(id); return `<button class="tile main" style="bottom:16px;background:${fc.m};color:${ON_ACCENT}" data-publish><span class="ico">✓</span>Publish ${byId[id].name} · ${z.spots.length}</button>`; }
  if (DIR === 'a') return wbRow();
  if (DIR === 'c' && z.secs.some((x) => x.o === 0) && st.hint) return `<p class="cap" style="bottom:22px">Drag a boulder up or down for its grade, sideways for its colour.<br>Tap it when it’s finished.</p>`;
  if (!z.secs.some((x) => x.o === 0) && z.secs.some((x) => x.o == null)) return `<p class="cap" style="bottom:22px">Tap an open section to take it.</p>`;
  return '';
}
// A: the whiteboard as a row: one chip per grade with how many are still needed; under it, the colours for the boulder you're on
function wbRow() {
  const z = Z[st.focus], q = st.sel ? Z[st.sel.w].spots[st.sel.i] : null, b = bank();
  if (!q) { const mine = z.secs.some((x) => x.o === 0); return mine || !z.secs.some((x) => x.o == null) ? `<p class="cap" style="bottom:22px">Tap a boulder to give it a grade and a colour.</p>` : `<p class="cap" style="bottom:22px">Tap an open section to take it.</p>`; }
  const chipsH = GR.map((g, i) => { const n = b.left[i], dim = !n && !b.set[i] && !b.plan[i]; if (dim && i > 9) return '<span></span>'; return `<button class="wb ${q.g === i ? 'on' : ''} ${n ? '' : 'zero'}" data-g="${i}" aria-label="${g}, ${n} still needed"><b>${g}</b><small>${n ? `${n} left` : b.over[i] ? `<span class="amb">+${b.over[i]}</span>` : '—'}</small></button>`; }).join('');
  const sws = ORDER.map((c) => `<button class="sw ${c === 'black' ? 'blk' : ''} ${q.c === c ? 'on' : ''}" style="background:${C[c]}" data-c="${c}" aria-label="${c}"></button>`).join('');
  const who = z.secs[q.sec].o;
  return `<div class="panel wbp" id="bank"><div class="hd"><span>${q.g != null ? `${GR[q.g]} ${q.c ? cap1(q.c) : ''}` : 'Pick a grade'}<small>${who === 0 ? 'yours' : S[who][0]}</small></span><span class="acts"><button data-swap>${st.swap ? 'Tap another' : 'Swap'}</button><button class="fin ${q.done ? 'on' : ''}" data-done>${q.done ? '✓ Finished' : 'Finished'}</button></span></div><div class="wbs">${chipsH}</div><div class="sws">${sws}</div></div>`;
}
// B: a small card on the boulder you tapped: its grade, its colour, finished
function card() {
  if (DIR !== 'b' || !st.sel || st.focus !== st.sel.w) return '';
  const q = Z[st.sel.w].spots[st.sel.i], b = bank(), who = Z[st.sel.w].secs[q.sec].o, g = q.g ?? shortest(b);
  const note = b.left[g] ? `${b.left[g]} more needed` : b.over[g] ? `<span class="amb">${b.over[g]} over plan</span>` : 'on plan';
  return `<div class="panel card" id="card"><div class="hd"><span>${who === 0 ? 'Yours' : S[who][0]}</span><button class="x" data-close aria-label="Close">✕</button></div>
    <div class="step"><button data-dg="-1" aria-label="Easier">‹</button><b style="background:${q.c ? C[q.c] : '#d9d8de'};color:${q.c && darkInk(q.c) ? '#fff' : '#16141c'}">${GR[g]}</b><button data-dg="1" aria-label="Harder">›</button><small>${note}</small></div>
    <div class="sws">${ORDER.map((c) => `<button class="sw ${c === 'black' ? 'blk' : ''} ${q.c === c ? 'on' : ''}" style="background:${C[c]}" data-c="${c}" aria-label="${c}"></button>`).join('')}</div>
    <div class="row2"><button class="gl2" data-swap>${st.swap ? 'Tap another boulder' : 'Swap places'}</button><button class="gl2 fin ${q.done ? 'on' : ''}" data-done>${q.done ? '✓ Finished' : 'Mark finished'}</button></div></div>`;
}
function placeCard() {
  const el = document.getElementById('card'); if (!el) return;
  const m = document.querySelector(`[data-spot="${st.sel.w}:${st.sel.i}"] .face`); if (!m) return;
  const r = m.getBoundingClientRect(), p = phone.getBoundingClientRect(), cw = el.offsetWidth, chh = el.offsetHeight, cx = r.left + r.width / 2 - p.left;
  const lab = [...document.querySelectorAll('[data-sec] rect')].reduce((y, e) => Math.max(y, e.getBoundingClientRect().bottom), r.bottom);
  let top = lab - p.top + 14; if (top + chh > phone.clientHeight - 10) top = r.top - p.top - chh - 18;
  el.style.left = Math.max(10, Math.min(phone.clientWidth - cw - 10, cx - cw / 2)) + 'px'; el.style.top = top + 'px';
}
function pins() {
  if (st.focus) return '';
  const ids = st.phase === 'plan' ? [...st.pick] : today().concat(W.map((w) => w.id).filter((id) => Z[id].up));
  const P = ids.map((id) => { const [x, y] = toPx(...PATH[id].mid); return { id, x, y: y - 14 }; });
  for (let it = 0; it < 30; it++) for (const a of P) for (const b of P) { if (a === b) continue; const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.1; if (d < 58) { const m = (58 - d) / 2; a.x -= (dx / d) * m; a.y -= (dy / d) * m; b.x += (dx / d) * m; b.y += (dy / d) * m; } }
  return P.map(({ id, x, y }) => {
    const z = Z[id]; let n = '', fill = '';
    if (st.phase === 'plan') n = `${ageOf(id)} wk`;
    else if (z.up) { n = 'up'; fill = `background:${fam(id).m};color:${ON_ACCENT}`; }
    else { const openS = z.secs.filter((x) => x.o == null).length, mine = z.secs.some((x) => x.o === 0); n = ready(id) ? 'ready' : openS ? `${openS} open` : `${z.spots.filter((q) => q.done).length}/${z.spots.length} ✓`; if (mine) n = 'you · ' + n; if (ready(id)) fill = `box-shadow:0 0 0 2px ${fam(id).m}`; }
    return `<button class="gl pin" data-pin="${id}" style="left:${x}px;top:${y}px;${fill}" aria-label="${byId[id].name}">${num(id)}<span class="n">${n}</span></button>`;
  }).join('');
}

// ---- render ----
function render() {
  vb = vb ?? [0, 0, 1, 1];
  phone.innerHTML = mapSVG() + topBar() + bottom() + card() + (st.toast ? `<div class="gl toast">${st.toast}</div>` : '') + bubbleHTML();
  const bk = document.getElementById('bank'), btm = bk ? phone.clientHeight - bk.offsetTop : st.focus && ready(st.focus) ? 72 : 56;
  const key = st.phase + '|' + st.focus; if (key !== viewKey) { viewKey = key; userVB = null; }
  vb = userVB ?? (st.focus ? fitFocus(70, btm + (DIR === 'b' && Z[st.focus].secs?.some((x) => x.o === 0) && !ready(st.focus) ? 230 : 16)) : fit(box(), 70, btm + 10)); glide(); placePins();
}
function placePins() { phone.querySelectorAll('.pin').forEach((p) => p.remove()); phone.insertAdjacentHTML('beforeend', pins()); placeCard(); }
function redraw() { const svg = document.getElementById('map'); if (svg) svg.innerHTML = mapSVG().replace(/^<svg[^>]*>|<\/svg>$/g, ''); placeCard(); }
function glide() {
  const svg = document.getElementById('map'), from = cur ?? vb, to = vb; cur = to;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || from.every((v, i) => Math.abs(v - to[i]) < 0.5)) { svg.setAttribute('viewBox', to.join(' ')); redraw(); return; }
  const t0 = performance.now(), D = 480, ease = (t) => 1 - (1 - t) ** 3;
  const card = document.getElementById('card'); if (card) card.style.visibility = 'hidden';
  const step = (now) => {
    const t = Math.min(1, (now - t0) / D), e = ease(t); cur = from.map((v, i) => v + (to[i] - v) * e);
    if (!svg.isConnected) return; svg.setAttribute('viewBox', cur.join(' '));
    if (t < 1) { phone.querySelectorAll('.pin').forEach((p) => p.remove()); phone.insertAdjacentHTML('beforeend', pins()); requestAnimationFrame(step); } else { cur = to; redraw(); placePins(); if (card) card.style.visibility = ''; }
  };
  requestAnimationFrame(step);
}
let toastT; const toast = (t) => { st.toast = t; clearTimeout(toastT); toastT = setTimeout(() => { st.toast = ''; phone.querySelector('.toast')?.remove(); }, 2400); };
function bubbleHTML() { if (!st.bubble) return ''; const [x, y] = st.bubble.at; return `<div class="gl bubble" style="left:${x}px;top:${y}px">${st.bubble.html}</div>`; }
function bubble(el, html) { const r = el.getBoundingClientRect(), p = phone.getBoundingClientRect(); st.bubble = { at: [r.left + r.width / 2 - p.left, r.top - p.top + 8], html }; phone.querySelector('.bubble')?.remove(); phone.insertAdjacentHTML('beforeend', bubbleHTML());
  const bl = phone.querySelector('.bubble'), half = bl.offsetWidth / 2, x = Math.max(half + 8, Math.min(phone.clientWidth - half - 8, st.bubble.at[0])); bl.style.left = x + 'px'; navigator.vibrate?.(8); }
function hideBubble() { st.bubble = null; phone.querySelector('.bubble')?.remove(); }
const about = (w, i) => { const q = Z[w].spots[i], o = Z[w].secs[q.sec].o; return `<b>${q.g != null ? `${GR[q.g]}${q.c ? ' ' + cap1(q.c) : ''}` : o == null ? 'Open section' : 'No grade yet'}</b> <span>· ${o == null ? 'tap to take it' : o === 0 ? 'yours' : S[o][0]}${q.done ? ' · finished' : ''}</span>`; };

// ---- actions ----
const yourFirstOpen = (id) => { const sp = Z[id].spots.map((q, i) => [q, i]).filter(([q]) => Z[id].secs[q.sec].o === 0); return (sp.find(([q]) => q.g == null || !q.c) || [])[1]; };
function giveBack(w, k) { Z[w].secs[k].o = null; secSpots(w, k).forEach(([q]) => Object.assign(q, { g: null, c: null, done: false })); }
function take(id, s) {
  const was = today().flatMap((w) => Z[w].secs.map((x, k) => [w, k, x])).find(([, , x]) => x.o === 0);
  if (was) { const [w, k] = was; if (!secSpots(w, k).some(([q]) => q.done)) giveBack(w, k); }
  claim(id, s, 0); const n = secSpots(id, s).length;
  if (DIR === 'a') { st.sel = { w: id, i: secSpots(id, s)[0][1] }; toast(`${n} boulders are yours`); }
  else if (DIR === 'b') toast(`Yours: ${secSpots(id, s).map(([q]) => GR[q.g]).join(', ')}. Tap one for its colour.`);
  else toast(`${n} boulders are yours`);
}
function nextOf(w, i) { const q = Z[w].spots[i], o = Z[w].secs[q.sec].o, rest = Z[w].spots.map((x, j) => [x, j]).filter(([x, j]) => j !== i && Z[w].secs[x.sec].o === o && (x.g == null || !x.c)); return rest.length ? { w, i: (rest.find(([, j]) => j > i) || rest[0])[1] } : null; }
function swapWith(w, i) { const a = Z[st.swap.w].spots[st.swap.i], b = Z[w].spots[i]; for (const k of ['g', 'c', 'done']) [a[k], b[k]] = [b[k], a[k]]; st.swap = null; st.sel = { w, i }; toast('Swapped'); }
phone.addEventListener('click', (e) => {
  if (suppress) { suppress = false; return; }
  hideBubble();
  const el = e.target.closest('[data-back],[data-start],[data-pin],[data-wall],[data-sec],[data-spot],[data-g],[data-c],[data-dg],[data-done],[data-swap],[data-close],[data-publish]');
  if (!el) { if (e.target.closest('.panel,.gl,.tile')) return; if (st.swap) st.swap = null; else if (st.sel) st.sel = null; else if (st.focus) st.focus = null; return render(); }
  const d = el.dataset;
  if (d.back !== undefined) { st.focus = null; st.sel = null; st.swap = null; }
  else if (d.start !== undefined) { startDay(); toast(`Day started · ${today().length} walls stripped`); }
  else if (d.close !== undefined) { st.sel = null; st.swap = null; }
  else if (d.pin || d.wall) { const id = d.pin || d.wall;
    if (st.phase === 'plan') st.pick.has(id) ? st.pick.delete(id) : st.pick.add(id);
    else if (st.focus !== id && (Z[id].state === 'today' || Z[id].up)) { st.focus = id; st.sel = null; st.swap = null; if (DIR === 'a') { const f = yourFirstOpen(id); if (f != null) st.sel = { w: id, i: f }; } }
    else if (st.focus === id) { st.sel = null; } }
  else if (d.sec) { const [w, s] = d.sec.split(':'), sec = Z[w].secs[+s]; if (sec.o == null) take(w, +s); else if (sec.o === 0 && !secSpots(w, +s).some(([q]) => q.done)) { giveBack(w, +s); st.sel = null; toast('Section given back'); } else return bubble(el, `<b>${sec.o === 0 ? 'Your section' : S[sec.o][0]}</b> <span>· ${secSpots(w, +s).length} boulders</span>`); }
  else if (d.spot) { const [w, i0] = d.spot.split(':'), i = +i0, q = Z[w].spots[i], sec = Z[w].secs[q.sec];
    if (sec.o == null) take(w, q.sec);
    else if (st.swap) { if (st.swap.w === w && st.swap.i === i) st.swap = null; else swapWith(w, i); }
    else if (DIR === 'c') { if (q.g == null || !q.c) return bubble(el, `<b>Drag it</b> <span>· ${q.g == null ? 'up or down for a grade' : 'sideways for a colour'}</span>`); q.done = !q.done; toast(`${GR[q.g]} ${q.c || ''} ${q.done ? 'finished' : 'not finished'}`); }
    else st.sel = st.sel && st.sel.w === w && st.sel.i === i ? null : { w, i }; }
  else if (d.g != null && st.sel) { const q = Z[st.sel.w].spots[st.sel.i]; q.g = +d.g; }
  else if (d.dg && st.sel) { const q = Z[st.sel.w].spots[st.sel.i]; q.g = Math.max(0, Math.min(13, (q.g ?? shortest(bank())) + +d.dg)); }
  else if (d.c && st.sel) { const { w, i } = st.sel, q = Z[w].spots[i]; q.c = d.c; if (q.g == null) q.g = shortest(bank()); if (DIR === 'a') { const nx = nextOf(w, i); if (nx) st.sel = nx; toast(`${GR[q.g]} ${q.c}${nx ? ' · next one' : ''}`); } }
  else if (d.done !== undefined && st.sel) { const q = Z[st.sel.w].spots[st.sel.i]; if (q.g == null || !q.c) { toast('Give it a grade and a colour first'); return render(); } q.done = !q.done; if (q.done) { const w = st.sel.w; st.sel = null; toast(ready(w) ? `${byId[w].name} is ready to publish` : `${GR[q.g]} ${q.c || ''} finished`); } }
  else if (d.swap !== undefined && st.sel) { st.swap = st.swap ? null : { ...st.sel }; }
  else if (d.publish !== undefined) { const id = st.focus, z = Z[id], n = z.spots.length; z.old = z.spots.map((q) => ({ g: q.g, c: q.c, t: q.t })); z.spots = []; z.secs = []; z.state = 'live'; z.up = true; st.focus = null; toast(`${byId[id].name} is up · ${n} climbs`); }
  render();
});

// ---- C: drag a boulder: up or down changes its grade, sideways its colour ----
let press = null, suppress = false;
phone.addEventListener('pointerdown', (e) => {
  suppress = false;
  const g = e.target.closest('.gl,.tile'); if (g) glassDown(g, e);
  const el = e.target.closest('svg [data-spot]'); if (!el) return;
  const [w, i] = el.dataset.spot.split(':'), q = Z[w].spots[+i];
  press = { el, w, i: +i, x: e.clientX, y: e.clientY, g0: q.g, c0: q.c, mode: null, held: false };
  if (DIR !== 'c' || Z[w].secs[q.sec].o == null) press.t = setTimeout(() => { if (!press || press.mode) return; press.held = true; suppress = true; bubble(el, about(w, +i)); }, 420);
});
addEventListener('pointermove', (e) => {
  if (!press) return; const dx = e.clientX - press.x, dy = e.clientY - press.y, d = Math.hypot(dx, dy);
  if (DIR !== 'c' || Z[press.w].secs[Z[press.w].spots[press.i].sec].o == null) { if (d > 8 && !press.held) { clearTimeout(press.t); press = null; } return; }
  if (!press.mode && d > 6) { press.mode = Math.abs(dy) > Math.abs(dx) ? 'g' : 'c'; st.dragging = press.i; st.hint = false; }
  if (!press.mode) return; e.preventDefault();
  const q = Z[press.w].spots[press.i];
  if (press.mode === 'g') q.g = Math.max(0, Math.min(13, (press.g0 ?? shortest(bank())) + Math.round(-dy / 28)));
  else { q.c = ORDER[(((ORDER.indexOf(press.c0 ?? 'blue') + Math.round(dx / 30)) % 9) + 9) % 9]; if (q.g == null) q.g = shortest(bank()); }
  const b = bank(); redraw(); const m = document.querySelector(`[data-spot="${press.w}:${press.i}"]`);
  if (m) bubble(m, press.mode === 'g' ? `<b>${GR[q.g]}</b> <span>· ${b.left[q.g] ? `${b.left[q.g]} more still needed` : b.over[q.g] ? `${b.over[q.g]} over plan` : 'on plan'}</span>` : `<b>${cap1(q.c)}</b> <span>· drag on for the next colour</span>`);
}, { passive: false });
addEventListener('pointerup', () => {
  if (!press) return; clearTimeout(press.t);
  if (press.mode) { suppress = true; st.dragging = null; const q = Z[press.w].spots[press.i]; press = null; hideBubble(); render(); const nb = phone.querySelector('.toast'); if (!nb) toast(`${GR[q.g]}${q.c ? ' ' + q.c : ''}`); render(); return; }
  if (press.held) setTimeout(hideBubble, 900);
  press = null;
});
addEventListener('pointercancel', () => { if (press) { clearTimeout(press.t); press = null; st.dragging = null; } });
phone.addEventListener('contextmenu', (e) => e.preventDefault());
// ---- the map moves: drag to pan, pinch or scroll to zoom ----
const fingers = new Map(); let pan = null, redrawT;
function setView(v) { cur = vb = userVB = v; document.getElementById('map')?.setAttribute('viewBox', v.join(' ')); phone.querySelectorAll('.pin').forEach((p) => p.remove()); phone.insertAdjacentHTML('beforeend', pins()); placeCard(); clearTimeout(redrawT); redrawT = setTimeout(redraw, 120); }
function zoomAt(px, py, f) { const v = cur, k = unitsPerPx(), X = v[0] + px * k, Y = v[1] + py * k; f = Math.min(Math.max(v[2] * f, 40), 1500) / v[2]; setView([X - px * k * f, Y - py * k * f, v[2] * f, v[3] * f]); }
phone.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('svg.map')) return;
  if (DIR === 'c' && press && Z[press.w].secs[Z[press.w].spots[press.i].sec].o != null) return; // the boulder takes this drag
  const r = phone.getBoundingClientRect(); fingers.set(e.pointerId, [e.clientX - r.left, e.clientY - r.top]);
  pan = { x: e.clientX, y: e.clientY, v: cur.slice(), moved: false, d0: null };
  if (fingers.size === 2) { const [a, b] = [...fingers.values()]; pan.d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); pan.mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; pan.w0 = cur[2]; }
});
addEventListener('pointermove', (e) => {
  if (!pan || (press && (press.held || press.mode))) return;
  const r = phone.getBoundingClientRect(); if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX - r.left, e.clientY - r.top]);
  if (fingers.size === 2 && pan.d0) { const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); zoomAt(pan.mid[0], pan.mid[1], (pan.w0 * pan.d0) / d / cur[2]); pan.moved = true; return; }
  const dx = e.clientX - pan.x, dy = e.clientY - pan.y; if (!pan.moved && Math.hypot(dx, dy) < 8) return;
  pan.moved = true; hideBubble(); const k = pan.v[2] / phone.clientWidth; setView([pan.v[0] - dx * k, pan.v[1] - dy * k, pan.v[2], pan.v[3]]);
});
addEventListener('pointerup', (e) => { fingers.delete(e.pointerId); if (pan && pan.moved) suppress = true; if (!fingers.size) pan = null; });
addEventListener('pointercancel', (e) => { fingers.delete(e.pointerId); pan = null; });
phone.addEventListener('wheel', (e) => { if (!e.target.closest('svg.map')) return; e.preventDefault(); const r = phone.getBoundingClientRect(); zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(e.deltaY * 0.002)); }, { passive: false });
// glass presses: grows, brightens under the finger, tips toward it, springs back
function glassDown(g, e) {
  const r = g.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
  g.style.setProperty('--px', x * 100 + '%'); g.style.setProperty('--py', y * 100 + '%'); g.classList.add('down');
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) g.style.transform = `perspective(500px) rotateY(${(x - 0.5) * 10}deg) rotateX(${-(y - 0.5) * 8}deg) scale(1.08)`;
  const up = () => { g.classList.remove('down'); g.style.transform = ''; removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
}
fresh();
if (PHASE !== 'plan') startDay();
if (PHASE === 'end') jumpToEnd();
new ResizeObserver(() => { cur = null; render(); }).observe(phone);
document.querySelectorAll('[data-dir]').forEach((a) => a.classList.toggle('on', a.dataset.dir === DIR));
addEventListener('hashchange', () => location.reload());
}
