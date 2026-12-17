// The setting day, everything on the map (owner, 2026-12-15: no menus, no lists, no sheets; liquid glass buttons;
// the bank in the climbs' own colours; "still needed" and "over plan" kept). Design: docs/superpowers/specs/
// 2026-12-15-setter-day-flow-design.md. One segmented control on top, one glass panel or button at the foot.
{
const W = WALLS, byId = Object.fromEntries(W.map((w) => [w.id, w])), byName = Object.fromEntries(W.map((w) => [w.name, w.id]));
// ---- each wall's line: the foot of its faces, joined where they touch, marks at half height on the wall.
// A wall whose faces don't join (the two sides of Hummingbird 9) keeps them as separate runs, filled left to right.
const PATH = {};
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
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
  for (r of rs) { if (d <= r.L) break; d -= r.L; }
  let i = 1; while (i < r.cum.length - 1 && r.cum[i] < d) i++;
  const a = r.pts[i - 1], b = r.pts[i], seg = r.cum[i] - r.cum[i - 1] || 1, f = Math.min(1, Math.max(0, (d - r.cum[i - 1]) / seg));
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
}
const FAM = { t: '#5FB8A6', s: '#6FA6CC', p: '#E6E6EA' };
const C = { red: '#E5484D', orange: '#F2620F', yellow: '#F7E23B', pink: '#F27FB8', blue: '#3E8BF0', green: '#35C27A', purple: '#9B6BFF', black: '#1B1B1F', white: '#F2F2F3' };
const ORDER = ['red', 'orange', 'yellow', 'pink', 'blue', 'green', 'purple', 'black', 'white'];
const WARM = ['red', 'orange', 'yellow', 'pink'], COOL = ['blue', 'green', 'purple'];
const GR = Array.from({ length: 14 }, (_, i) => 'V' + i);
const WT = [6, 10, 13, 14, 13, 11, 9, 7, 5, 3, 2, 1, 0.45, 0.15]; // the gym's curve, V0 to V13
const S = ['Max Tran', 'Juliana Reyes', 'Dev Kapoor', 'Ana Lima', 'Tom Saito', 'Mia Park', 'Cole Nash', 'Rae Brooks']; // 0 is you
const CREW = 8, PER = 4;
const AGE = { 'Hummingbird 9': 7, 'Hummingbird 10': 7, 'Comp Wall 16': 6, 'Hummingbird 11': 5, 'Arch 2': 5, 'Wave Wall 4': 5, 'Comp Wall 15': 4, 'Geo 21': 4, 'Hummingbird 7': 3, 'Arch 3': 3 };
const ageOf = (id) => AGE[byId[id].name] ?? 1 + (byId[id].n % 3);
const num = (id) => (byId[id].name.match(/(\d+)$/) || [, byId[id].name[0]])[1];
const cap1 = (s) => s[0].toUpperCase() + s.slice(1);
const darkInk = (c) => c === 'black' || c === 'purple' || c === 'blue' || c === 'red';

// ---- the gym, seeded so every visit looks the same ----
let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const TOTAL = W.reduce((n, w) => n + w.pins.length, 0);
const TARGET = (() => { const sum = WT.reduce((a, b) => a + b), raw = WT.map((v) => (v / sum) * TOTAL), t = raw.map(Math.floor); const left = TOTAL - t.reduce((a, b) => a + b, 0); raw.map((v, i) => [v - t[i], i]).sort((a, b) => b[0] - a[0]).slice(0, left).forEach(([, i]) => t[i]++); return t; })();
let Z = {}, st = {};
function fresh() {
  seed = 11;
  const g = TARGET.flatMap((n, gr) => Array(n).fill(gr)); for (let i = g.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [g[i], g[j]] = [g[j], g[i]]; }
  let k = 0; Z = {};
  for (const w of W) { const n = w.pins.length; Z[w.id] = { state: 'live', old: w.pins.map((_, i) => ({ g: g[k++], c: (i % 2 ? COOL : WARM)[Math.floor(rnd() * 3)], t: (i + 0.5) / n })), spots: [] }; }
  st = { mode: 'strip', focus: null, sel: null, pick: new Set(), published: false, toast: '', bubble: null, seeded: { set: false, check: false } };
  suggest();
}
function suggest() { st.pick = new Set(); let n = 0; for (const w of [...W].sort((a, b) => ageOf(b.id) - ageOf(a.id))) { if (n >= CREW * PER) break; st.pick.add(w.id); n += w.pins.length; } }
const spot = (o, t, fill = false) => ({ o, g: null, c: null, tick: false, up: false, fill, t });
function strip(id) { const n = Z[id].old.length; Z[id].state = 'stripped'; Z[id].old = []; Z[id].spots = Array.from({ length: n }, (_, i) => spot(null, (i + 0.5) / n)); }
const isToday = (id) => Z[id].state === 'stripped' || Z[id].spots.length > 0;
const today = () => W.map((w) => w.id).filter(isToday);
const all = () => today().flatMap((w) => Z[w].spots.map((s, i) => ({ w, i, s })));
function bank() {
  const liveOld = Array(14).fill(0), set = Array(14).fill(0), cols = Array.from({ length: 14 }, () => []);
  for (const z of Object.values(Z)) z.old.forEach((o) => liveOld[o.g]++);
  for (const { s } of all()) if (s.g != null) { set[s.g]++; s.c && cols[s.g].push(s.c); }
  const plan = TARGET.map((t, g) => Math.max(0, t - liveOld[g] - (Object.values(Z).some((z) => z.state === 'stripped') ? 0 : t)));
  return { plan, set, cols, left: plan.map((p, g) => Math.max(0, p - set[g])), over: plan.map((p, g) => Math.max(0, set[g] - p)) };
}
const sum = (a) => a.reduce((x, y) => x + y, 0);
const shortest = (b) => b.left.reduce((best, v, g) => (v > b.left[best] ? g : best), 0);
function paint(s, i) { const b = bank(); s.g = shortest(b); s.c = (i % 2 ? COOL : WARM)[Math.floor(rnd() * 3)]; }
// the crew arrives: runs of four, left to right, zone by zone
function seedSet() {
  if (st.seeded.set) return; st.seeded.set = true;
  if (!today().length) [...st.pick].forEach(strip);
  const open = () => all().filter((x) => x.s.o == null);
  for (let who = 1; who <= 5; who++) { const zone = open()[0]?.w; open().filter((x) => x.w === zone).slice(0, PER).forEach((x) => (x.s.o = who)); }
  for (const { s, i } of all()) if (s.o != null && rnd() < 0.7) paint(s, i);
}
function seedCheck() {
  seedSet(); if (st.seeded.check) return; st.seeded.check = true;
  for (const who of [6, 7, 0]) open4(who);
  function open4(who) { all().filter((x) => x.s.o == null).slice(0, PER).forEach((x) => (x.s.o = who)); }
  const h11 = byName['Hummingbird 11']; if (!Z[h11].spots.length) { addFill(h11, 7); }
  for (const { s, i } of all()) if (s.o != null && s.g == null) paint(s, i);
  let n = 0; for (const { s } of all()) if (s.g != null) s.tick = ++n % 6 !== 0;
}
function addFill(id, who) {
  const z = Z[id], ts = [0, ...z.old.map((o) => o.t), ...z.spots.map((s) => s.t), 1].sort((a, b) => a - b);
  let best = 0; for (let i = 1; i < ts.length; i++) if (ts[i] - ts[i - 1] > ts[best + 1] - ts[best]) best = i - 1;
  const s = spot(who, (ts[best] + ts[best + 1]) / 2, true); z.spots.push(s); z.spots.sort((a, b) => a.t - b.t); return z.spots.indexOf(s);
}

// ---- geometry: fit a box between the top control and the bottom glass ----
const phone = document.getElementById('phone');
let cur = null, vb = null, userVB = null, viewKey = '';
function fitFocus(T, B) {
  const id = st.focus, pw = phone.clientWidth, ph = phone.clientHeight, avail = Math.max(120, ph - T - B), M = 14;
  const at = (s) => { const c = chips(id, s), h = (c.w * 0.34 + 4) * s, w = (c.w / 2 + 4) * s, xs = c.P.map((q) => q[0]), ys = c.P.map((q) => q[1]); return { c, bb: [Math.min(...xs) - w, Math.min(...ys) - h, Math.max(...xs) + w, Math.max(...ys) + h] }; };
  const need = (bb) => Math.max((bb[2] - bb[0]) / (pw - 2 * M), (bb[3] - bb[1]) / (avail - 2 * M));
  let s = need(PATH[id].bb) * 1.02; for (let i = 0; i < 8; i++) { const r = at(s), n = need(r.bb); if (n > s) s = n * 1.01; else break; } // all marks in view
  for (let z = s * 0.95; z > s * 0.4; z *= 0.95) { const r = at(z); if (at(s).c.w >= 24) break; if (need(r.bb) > z) break; s = z; } // closer, while the marks still fit
  const bb = at(s).bb, cx = (bb[0] + bb[2]) / 2, cy = (bb[1] + bb[3]) / 2;
  return [cx - (pw * s) / 2, cy - (T + avail / 2) * s, pw * s, ph * s];
}
function fit(b, T, B) {
  const pw = phone.clientWidth, ph = phone.clientHeight, P = 26;
  let [x0, y0, x1, y1] = b; const minW = st.focus ? 120 : 260; if (x1 - x0 < minW) { const c = (x0 + x1) / 2; x0 = c - minW / 2; x1 = c + minW / 2; }
  const avail = Math.max(120, ph - T - B); let s = Math.max((x1 - x0) / (pw - 2 * P), (y1 - y0) / (avail - 2 * P));
  const w = pw * s, h = ph * s, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return [cx - w / 2, cy - (T + avail / 2) * s, w, h];
}
function box() {
  const ids = st.mode === 'strip' || !today().length ? W.map((w) => w.id) : today();
  return ids.reduce((b, id) => { const q = byId[id].bb; return [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[2]), Math.max(b[3], q[3])]; }, [1e9, 1e9, -1e9, -1e9]);
}
const unitsPerPx = () => { const v = cur ?? vb; return Math.max(v[2] / phone.clientWidth, v[3] / phone.clientHeight); };
function toPx(x, y) { const v = cur ?? vb, k = unitsPerPx(), pw = phone.clientWidth, ph = phone.clientHeight; return [(x - v[0]) / k + (pw - v[2] / k) / 2, (y - v[1]) / k + (ph - v[3] / k) / 2]; }

// ---- the map ----
function mapSVG() {
  const k = Math.max(vb[2] / phone.clientWidth, vb[3] / phone.clientHeight), f = st.focus;
  let s = `<svg class="map" id="map" viewBox="${(cur ?? vb).join(' ')}" preserveAspectRatio="xMidYMid meet">`;
  for (const w of [...W].sort((a, b) => a.bb[3] - b.bb[3])) {
    const picked = st.mode === 'strip' && st.pick.has(w.id), on = f === w.id, lit = st.mode === 'strip' ? picked : isToday(w.id);
    const op = f ? (on ? 1 : 0.22) : st.mode === 'strip' ? (picked ? 1 : 0.5) : lit ? 1 : 0.32;
    s += `<g opacity="${op}" data-wall="${w.id}" style="cursor:pointer;transition:opacity .3s">`;
    for (const [d, sh] of w.faces) s += `<path d="${d}" fill="hsl(240 4% ${(picked || on ? 26 : 17) + sh * 16}%)" stroke="#0e0e10" stroke-width="${0.6 * k}"/>`;
    s += `<path d="${w.cap}" fill="none" stroke="transparent" stroke-width="${16 * k}" stroke-linejoin="round"/>`;
    s += `<path d="${w.cap}" fill="${picked ? '#e9e8ee' : '#2b2b31'}" stroke="${picked || on ? '#ffffff' : FAM[w.f]}" stroke-width="${(picked || on ? 2.4 : 1.8) * k}" stroke-linejoin="round"/></g>`;
  }
  if (f) s += marks(f);
  return s + '</svg>';
}
function layout(id) {
  const z = Z[id], list = [...z.old.map((o) => ({ ...o, old: true })), ...z.spots.map((q, i) => ({ ...q, i }))].sort((a, b) => a.t - b.t);
  const P = list.map((m, j) => at(id, (j + 0.5) / list.length)); let gap = PATH[id].L / Math.max(1, list.length);
  for (let i = 1; i < P.length; i++) gap = Math.min(gap, dist(P[i], P[i - 1])); // a corner brings two neighbours closer
  return { list, P, gap };
}
// The biggest chip (px) that touches nothing at zoom k: one row on the wall, or two staggered rows on its face when
// one row would leave the grades unreadable.
function chips(id, k) {
  const base = layout(id).P;
  const place = (w, two) => base.map((q, j) => [q[0], q[1] + (two ? (j % 2 ? 1 : -1) * (w * k * 0.68 * 0.8 + 3 * k) : 0)]);
  const clear = (Q, w) => { const hw = (w / 2 + 3) * k, hh = (w * 0.34 + 3) * k; for (let i = 0; i < Q.length; i++) for (let j = i + 1; j < Q.length; j++) if (Math.abs(Q[i][0] - Q[j][0]) < 2 * hw && Math.abs(Q[i][1] - Q[j][1]) < 2 * hh) return false; return true; };
  const best = (two) => { let w = 30; while (w > 12 && !clear(place(w, two), w)) w -= 0.5; return { w, P: place(w, two) }; };
  const a = best(false); if (a.w >= 22) return a;
  const b = best(true); return b.w > a.w ? b : a;
}
function marks(id) {
  const z = Z[id], k = unitsPerPx(), { list, P, gap } = layout(id);
  // one row when the grades fit; otherwise two staggered rows on the wall face, so no chip shrinks to a dot
  const c = chips(id, k); P.splice(0, P.length, ...c.P); const wpx = c.w, cw = wpx * k, ch = cw * 0.68, rx = cw * 0.24, text = wpx >= 19, fs = (wpx < 24 ? 10 : 11) * k;
  let s = '';
  // warm next to warm: a short amber bar under each of the two
  list.forEach((m, j) => { const warmBy = [list[j - 1], list[j + 1]].some((n) => n && !n.old && WARM.includes(n.c)); if (!m.old && WARM.includes(m.c) && warmBy) s += `<line x1="${P[j][0] - cw * 0.35}" y1="${P[j][1] + ch * 0.5 + 4 * k}" x2="${P[j][0] + cw * 0.35}" y2="${P[j][1] + ch * 0.5 + 4 * k}" stroke="#ffb020" stroke-width="${2 * k}" stroke-linecap="round"/>`; });
  list.forEach((m, j) => {
    const [x, y] = P[j];
    if (m.old) { s += `<g data-old="${id}:${j}" opacity=".42" style="cursor:pointer"><rect x="${x - cw / 2}" y="${y - ch / 2}" width="${cw}" height="${ch}" rx="${rx}" fill="${C[m.c]}"/>${text ? `<text x="${x}" y="${y + fs * 0.36}" text-anchor="middle" font-size="${fs}" font-weight="600" fill="${darkInk(m.c) ? '#fff' : '#16141c'}">${GR[m.g]}</text>` : ''}</g>`; return; }
    const q = z.spots[m.i], mine = q.o === 0, sel = st.sel && st.sel.w === id && st.sel.i === m.i, lift = st.lift && st.lift.w === id && st.lift.i === m.i;
    const fill = q.g != null ? C[q.c] : q.o == null ? 'none' : 'rgb(255 255 255 / .2)';
    const stroke = q.g == null && q.o == null ? 'rgb(255 255 255 / .55)' : q.c === 'black' ? 'rgb(255 255 255 / .6)' : 'none';
    s += `<g class="mk ${sel ? 'sel' : ''} ${lift ? 'lift' : ''} ${st.born === id ? 'born' : ''}" data-spot="${id}:${m.i}" style="cursor:pointer;animation-delay:${j * 25}ms"><rect x="${x - cw / 2 - 6 * k}" y="${y - ch / 2 - 8 * k}" width="${cw + 12 * k}" height="${ch + 16 * k}" fill="transparent"/>`;
    if (mine || sel) s += `<rect x="${x - cw / 2 - 2 * k}" y="${y - ch / 2 - 2 * k}" width="${cw + 4 * k}" height="${ch + 4 * k}" rx="${rx + 2 * k}" fill="none" stroke="#fff" stroke-width="${(sel ? 2.2 : 1.6) * k}"/>`;
    if (q.up === false && st.published && q.g != null && !q.tick) s += `<rect x="${x - cw / 2 - 2.6 * k}" y="${y - ch / 2 - 2.6 * k}" width="${cw + 5.2 * k}" height="${ch + 5.2 * k}" rx="${rx + 2.6 * k}" fill="none" stroke="#ffb020" stroke-width="${1.8 * k}" stroke-dasharray="${3 * k} ${2 * k}"/>`;
    s += `<rect class="face" x="${x - cw / 2}" y="${y - ch / 2}" width="${cw}" height="${ch}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${1.2 * k}" ${q.g == null && q.o == null ? `stroke-dasharray="${2.5 * k} ${2 * k}"` : ''}/>`;
    if (q.g != null && text) s += `<text x="${x}" y="${y + fs * 0.36}" text-anchor="middle" font-size="${fs}" font-weight="600" fill="${darkInk(q.c) ? '#fff' : '#16141c'}">${GR[q.g]}</text>`;
    if (q.tick && (st.mode === 'check' || q.up)) { const tx = x + cw / 2, ty = y - ch / 2; s += `<circle cx="${tx}" cy="${ty}" r="${5 * k}" fill="#f2f2f3" stroke="#121214" stroke-width="${k}"/><path d="M${tx - 2.4 * k} ${ty}l${1.7 * k} ${1.7 * k} ${3 * k} -${3.2 * k}" fill="none" stroke="#121214" stroke-width="${1.4 * k}" stroke-linecap="round"/>`; }
    s += '</g>';
  });
  return s;
}

// ---- the glass on top ----
function seg() { return st.focus ? '' : `<div class="gl seg" role="group" aria-label="Part of the day">${['strip', 'set', 'check'].map((m) => `<button data-mode="${m}" aria-pressed="${st.mode === m}">${cap1(m)}</button>`).join('')}</div>`; }
function backBtn() {
  if (!st.focus) return ''; const z = Z[st.focus], open = z.spots.filter((q) => q.o == null).length;
  const sub = z.state === 'live' && !z.spots.length ? `up ${ageOf(st.focus)} weeks` : st.mode === 'check' ? `${z.spots.filter((q) => q.tick).length} of ${z.spots.filter((q) => q.g != null).length} ticked` : open ? `${open} open` : `${z.spots.filter((q) => q.g != null).length} of ${z.spots.length} set`;
  return `<button class="gl back" data-back aria-label="Back to the gym"><span>‹ ${byId[st.focus].name}</span><small>${sub}</small></button>`;
}
function bankPanel() {
  const b = bank(), selS = st.sel ? Z[st.sel.w].spots[st.sel.i] : null, need = sum(b.left), over = sum(b.over);
  const hdL = `<span>${need} still needed${over ? ` · <span class="amb">${over} over plan</span>` : ''}</span>`;
  const hdR = selS ? `<button data-give>Give back</button>` : st.mode === 'check' ? `<span style="color:#c9c8cf">${all().filter((x) => x.s.tick).length} ticked</span>` : '';
  const cols = GR.map((g, i) => {
    const tiles = []; const cs = [...b.cols[i]].sort((a, c) => ORDER.indexOf(a) - ORDER.indexOf(c));
    cs.forEach((c, j) => tiles.push(`<i class="${j >= b.plan[i] ? 'ovr' : ''} ${c === 'black' ? 'blk' : ''}" style="background:${C[c]}"></i>`));
    for (let j = 0; j < b.left[i]; j++) tiles.push('<i class="need"></i>');
    const empty = !b.plan[i] && !b.set[i];
    return `<button class="col ${empty ? 'dim' : ''} ${selS && selS.g === i ? 'on' : ''}" data-g="${i}" ${selS ? '' : 'tabindex="-1"'} aria-label="${g}: ${b.set[i]} set, ${b.left[i]} still needed${b.over[i] ? `, ${b.over[i]} over plan` : ''}"><span class="stk">${tiles.slice(0, 8).join('')}</span><span>${g}</span></button>`;
  }).join('');
  const sws = selS ? `<div class="sws">${ORDER.map((c, j) => `${j === 4 || j === 7 ? '<span style="width:4px"></span>' : ''}<button class="sw ${c === 'black' ? 'blk' : ''} ${selS.c === c ? 'on' : ''}" style="background:${C[c]}" data-c="${c}" aria-label="${c}"></button>`).join('')}</div>` : '';
  return `<div class="panel bank" id="bank"><div class="hd">${hdL}${hdR}</div><div class="cols">${cols}</div>${sws}</div>`;
}
function bottom() {
  if (st.mode === 'strip') {
    const n = [...st.pick].reduce((a, id) => a + Z[id].old.length, 0);
    return `<p class="cap" style="bottom:72px">${st.pick.size ? 'Oldest walls first, enough for 8 setters. Tap a wall to add or remove it.' : 'Tap the walls whose holds are off.'}</p>${st.pick.size ? `<button class="gl ind main" style="bottom:14px" data-strip>Strip ${st.pick.size} wall${st.pick.size > 1 ? 's' : ''} · ${n} climbs</button>` : ''}`;
  }
  let h = bankPanel();
  if (st.mode === 'check') {
    const ready = all().filter((x) => x.s.g != null && x.s.tick && !x.s.up).length, held = all().filter((x) => x.s.g != null && !x.s.tick).length;
    h = h.replace('class="panel bank"', 'class="panel bank" style="bottom:72px"');
    if (ready) h += `<button class="gl ind main" style="bottom:14px" data-publish>${st.published ? `Put up ${ready}` : `Publish ${ready}`}</button>`;
    else if (st.published) h += `<p class="cap" style="bottom:16px">${held ? `${held} held back. Their setters and the head setters get a reminder each morning.` : 'Everything is up.'}</p>`;
  }
  return h;
}
function floatBtn() {
  if (!st.focus || st.sel) return '';
  const z = Z[st.focus], open = z.spots.filter((q) => q.o == null).length;
  if (st.mode === 'set' && z.state === 'stripped' && open) return `<button class="gl float" data-take>Take ${Math.min(PER, open)}</button>`;
  if (st.mode === 'set' && z.state === 'live') return `<button class="gl float" data-fill>Add a boulder</button>`;
  const un = z.spots.filter((q) => q.g != null && !q.tick).length;
  if (st.mode === 'check' && un) return `<button class="gl float" data-tickall>Tick all ${un}</button>`;
  return '';
}
function pins() {
  if (st.focus) return '';
  const ids = st.mode === 'strip' ? W.map((w) => w.id).filter((id) => st.pick.has(id) || Z[id].state === 'stripped') : today();
  const P = ids.map((id) => { const [x, y] = toPx(...PATH[id].mid); return { id, x, y: y - 14 }; });
  for (let it = 0; it < 30; it++) for (const a of P) for (const b of P) { if (a === b) continue; const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.1; if (d < 58) { const m = (58 - d) / 2; a.x -= (dx / d) * m; a.y -= (dy / d) * m; b.x += (dx / d) * m; b.y += (dy / d) * m; } }
  return P.map(({ id, x, y }) => {
    const z = Z[id], set = z.spots.filter((q) => q.g != null);
    let n = '', amb = false, on = false;
    if (st.mode === 'strip') { on = st.pick.has(id); n = on ? `${ageOf(id)} wk` : 'stripped'; }
    else if (st.mode === 'set') n = z.state === 'live' ? 'fill-in' : `${set.length}/${z.spots.length}`;
    else { const held = st.published && set.some((q) => !q.tick); n = held ? `${set.filter((q) => !q.tick).length} held` : `${set.filter((q) => q.tick).length}/${set.length} ✓`; amb = held; }
    return `<button class="gl pin ${on ? 'on' : ''}" data-pin="${id}" style="left:${x}px;top:${y}px" aria-label="${byId[id].name}">${num(id)}<span class="n ${amb ? 'amb' : ''}">${n}</span></button>`;
  }).join('');
}

// ---- render ----
function render() {
  if (st.mode !== 'strip' && st.sel && Z[st.sel.w].spots[st.sel.i]?.o !== 0) st.sel = null;
  vb = vb ?? [0, 0, 1, 1];
  phone.innerHTML = mapSVG() + seg() + backBtn() + bottom() + floatBtn() + (st.toast ? `<div class="gl toast">${st.toast}</div>` : '') + bubbleHTML();
  const bk = document.getElementById('bank'), btm = st.mode === 'strip' ? 96 : (bk ? phone.clientHeight - bk.offsetTop : 80);
  const fl = phone.querySelector('.float'); if (fl) fl.style.bottom = btm + 12 + 'px';
  const key = st.mode + '|' + st.focus; if (key !== viewKey) { viewKey = key; userVB = null; }
  vb = userVB ?? (st.focus ? fitFocus(70, btm + 64) : fit(box(), 64, btm + 8)); glide(); placePins();
}
function placePins() { phone.querySelectorAll('.pin').forEach((p) => p.remove()); phone.insertAdjacentHTML('beforeend', pins()); }
function glide() {
  const svg = document.getElementById('map'), from = cur ?? vb, to = vb; cur = to;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || from.every((v, i) => Math.abs(v - to[i]) < 0.5)) { svg.setAttribute('viewBox', to.join(' ')); svg.innerHTML = mapSVG().replace(/^<svg[^>]*>|<\/svg>$/g, ''); return; }
  const t0 = performance.now(), D = 480, ease = (t) => 1 - (1 - t) ** 3; let raf;
  const step = (now) => {
    const t = Math.min(1, (now - t0) / D), e = ease(t); cur = from.map((v, i) => v + (to[i] - v) * e);
    if (!svg.isConnected) return; svg.setAttribute('viewBox', cur.join(' '));
    if (t < 1) { placePins(); raf = requestAnimationFrame(step); } else { cur = to; svg.innerHTML = mapSVG().replace(/^<svg[^>]*>|<\/svg>$/g, ''); placePins(); }
  };
  raf = requestAnimationFrame(step);
}
let toastT; const toast = (t) => { st.toast = t; clearTimeout(toastT); toastT = setTimeout(() => { st.toast = ''; phone.querySelector('.toast')?.remove(); }, 2400); };
function bubbleHTML() { if (!st.bubble) return ''; const [x, y] = st.bubble.at; return `<div class="gl bubble" style="left:${x}px;top:${y}px">${st.bubble.html}</div>`; }
let bubT; function bubble(el, html, ms) { const r = el.getBoundingClientRect(), p = phone.getBoundingClientRect(); st.bubble = { at: [r.left + r.width / 2 - p.left, r.top - p.top + 8], html }; phone.querySelector('.bubble')?.remove(); phone.insertAdjacentHTML('beforeend', bubbleHTML()); clearTimeout(bubT); if (ms) bubT = setTimeout(hideBubble, ms); navigator.vibrate?.(8); }
function hideBubble() { st.bubble = null; phone.querySelector('.bubble')?.remove(); }
function aboutWall(id) { const z = Z[id]; return `<b>${byId[id].name}</b> <span>· ${z.state === 'live' ? `${z.old.length} climbs · up ${ageOf(id)} weeks` : `${z.spots.filter((q) => q.o == null).length} open of ${z.spots.length}`}</span>`; }
function aboutSpot(w, i) { const q = Z[w].spots[i]; return `<b>${q.g != null ? `${GR[q.g]} ${cap1(q.c)}` : q.o == null ? 'Open spot' : 'Not set yet'}</b> <span>· ${q.o == null ? 'nobody yet' : q.o === 0 ? 'yours' : S[q.o]}${q.fill ? ' · fill-in' : ''}${q.tick ? ' · ticked' : ''}</span>`; }

// ---- actions ----
function setMode(m) {
  st.mode = m; st.focus = null; st.sel = null; st.published = m === 'check' ? st.published : st.published;
  if (m === 'set') seedSet(); if (m === 'check') seedCheck();
}
function doStrip() {
  const ids = [...st.pick], n = ids.reduce((a, id) => a + Z[id].old.length, 0);
  ids.forEach(strip); st.pick = new Set(); st.mode = 'set'; seedSet(); toast(`Stripped ${ids.length} walls · ${n} spots open`);
}
function select(w, i) { st.sel = st.sel && st.sel.w === w && st.sel.i === i ? null : { w, i }; }
function takeN(id) { const open = Z[id].spots.map((q, i) => (q.o == null ? i : -1)).filter((i) => i >= 0).slice(0, PER); open.forEach((i) => (Z[id].spots[i].o = 0)); toast(`${open.length} spots are yours`); }
function warmNote(w, i) { const sp = Z[w].spots, q = sp[i]; if (!WARM.includes(q.c)) return ''; const nb = [sp[i - 1], sp[i + 1]].find((x) => x && WARM.includes(x.c)); return nb ? `${cap1(q.c)} next to ${nb.c}: both warm` : ''; }
phone.addEventListener('click', (e) => {
  if (suppress) { suppress = false; return; }
  hideBubble();
  const el = e.target.closest('[data-mode],[data-back],[data-strip],[data-pin],[data-take],[data-fill],[data-tickall],[data-publish],[data-give],[data-g],[data-c],[data-spot],[data-old],[data-wall]');
  if (!el) { if (e.target.closest('.panel,.gl')) return; if (st.sel) st.sel = null; else if (st.focus) st.focus = null; return render(); }
  const d = el.dataset;
  if (d.mode) setMode(d.mode);
  else if (d.back !== undefined) { st.focus = null; st.sel = null; }
  else if (d.strip !== undefined) doStrip();
  else if (d.pin || d.wall) { const id = d.pin || d.wall;
    if (st.mode === 'strip') { if (Z[id].state === 'live') st.pick.has(id) ? st.pick.delete(id) : st.pick.add(id); }
    else if (st.focus === id) { st.sel = null; }
    else if (st.mode === 'set' || isToday(id)) { st.focus = id; st.sel = null; st.born = null; } }
  else if (d.take !== undefined) takeN(st.focus);
  else if (d.fill !== undefined) { const i = addFill(st.focus, 0); st.sel = { w: st.focus, i }; }
  else if (d.tickall !== undefined) Z[st.focus].spots.forEach((q) => q.g != null && (q.tick = true));
  else if (d.publish !== undefined) { const up = all().filter((x) => x.s.g != null && x.s.tick && !x.s.up); up.forEach((x) => (x.s.up = true)); const was = st.published; st.published = true; for (const id of today()) Z[id].spots = Z[id].spots.filter((q) => q.g != null); const held = all().filter((x) => !x.s.tick).length; toast(was ? `${up.length} more up` : `${up.length} live${held ? ` · ${held} held back` : ''}`); st.focus = null; }
  else if (d.give !== undefined && st.sel) { const { w, i } = st.sel, q = Z[w].spots[i]; if (q.fill) Z[w].spots.splice(i, 1); else Object.assign(q, { o: null, g: null, c: null, tick: false }); st.sel = null; toast('Given back'); }
  else if (d.g != null && st.sel) Z[st.sel.w].spots[st.sel.i].g = +d.g;
  else if (d.c && st.sel) { const { w, i } = st.sel, q = Z[w].spots[i]; q.c = d.c; if (q.g == null) q.g = shortest(bank()); st.sel = null; toast(warmNote(w, i) || `${GR[q.g]} ${q.c}`); }
  else if (d.spot) { const [w, i] = d.spot.split(':'), q = Z[w].spots[+i];
    if (st.mode === 'check') { if (q.g != null) q.tick = !q.tick; else return bubble(el, aboutSpot(w, +i), 1400); }
    else if (q.o == null) { q.o = 0; st.sel = { w, i: +i }; }
    else if (q.o === 0) select(w, +i);
    else return bubble(el, aboutSpot(w, +i), 1400); }
  else if (d.old) return bubble(el, `<b>Up ${ageOf(st.focus)} weeks</b> <span>· stays until this wall is stripped</span>`, 1400);
  render();
});
// ---- hold: what it is; keep holding and slide to move one of yours ----
let press = null, suppress = false;
phone.addEventListener('pointerdown', (e) => {
  suppress = false;
  const g = e.target.closest('.gl'); if (g) glassDown(g, e);
  const el = e.target.closest('svg [data-spot], svg [data-wall], .pin'); if (!el) return;
  press = { el, x: e.clientX, y: e.clientY, held: false, drag: null };
  press.t = setTimeout(() => {
    if (!press) return; press.held = true; suppress = true;
    if (el.dataset.spot) { const [w, i] = el.dataset.spot.split(':'), q = Z[w].spots[+i];
      if (q.o === 0 && q.g != null && st.mode === 'set') { st.lift = { w, i: +i }; st.sel = null; const svg = document.getElementById('map'); svg.innerHTML = mapSVG().replace(/^<svg[^>]*>|<\/svg>$/g, ''); press.el = svg.querySelector(`[data-spot="${w}:${i}"]`); }
      bubble(press.el, aboutSpot(w, +i)); }
    else bubble(el, aboutWall(el.dataset.wall || el.dataset.pin));
  }, 420);
});
addEventListener('pointermove', (e) => {
  if (!press) return; const d = Math.hypot(e.clientX - press.x, e.clientY - press.y);
  if (!press.held) { if (d > 8) { clearTimeout(press.t); press = null; } return; }
  if (!press.drag && d > 6 && st.lift) { hideBubble(); const q = Z[st.lift.w].spots[st.lift.i], g = document.createElement('div'); g.className = 'ghost'; g.textContent = GR[q.g]; Object.assign(g.style, { background: C[q.c], color: darkInk(q.c) ? '#fff' : '#16141c', width: '34px', height: '24px' }); document.body.appendChild(g); press.drag = g; }
  if (press.drag) { e.preventDefault(); press.drag.style.left = e.clientX + 'px'; press.drag.style.top = e.clientY + 'px'; document.querySelectorAll('.drop').forEach((x) => x.classList.remove('drop')); document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-spot]')?.classList.add('drop'); }
}, { passive: false });
addEventListener('pointerup', (e) => {
  if (!press) return; clearTimeout(press.t);
  if (press.drag) {
    press.drag.remove(); const tgt = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-spot]'), a = Z[st.lift.w].spots[st.lift.i];
    if (tgt) { const [w, i] = tgt.dataset.spot.split(':'), b = Z[w].spots[+i];
      if (b === a) {} else if (b.o === 0) { [a.g, b.g] = [b.g, a.g]; [a.c, b.c] = [b.c, a.c]; toast(a.g != null ? 'Swapped' : 'Moved'); }
      else if (b.o == null) { b.o = 0; Object.assign(b, { g: a.g, c: a.c }); Object.assign(a, { g: null, c: null }); toast('Moved'); }
      else toast(`That one is ${S[b.o]}’s`); }
    st.lift = null; press = null; hideBubble(); render(); return;
  }
  if (press.held) { if (st.lift) { st.lift = null; render(); } setTimeout(hideBubble, 900); }
  press = null;
});
addEventListener('pointercancel', () => { if (press) { clearTimeout(press.t); press.drag?.remove(); press = null; st.lift = null; } });
phone.addEventListener('contextmenu', (e) => e.preventDefault());
// ---- the map moves: drag to pan, pinch or scroll to zoom ----
const fingers = new Map(); let pan = null, redrawT;
const svgEl = () => document.getElementById('map');
function setView(v) { cur = vb = userVB = v; svgEl()?.setAttribute('viewBox', v.join(' ')); placePins(); clearTimeout(redrawT); redrawT = setTimeout(() => { const m = svgEl(); if (m) m.innerHTML = mapSVG().replace(/^<svg[^>]*>|<\/svg>$/g, ''); }, 120); }
function zoomAt(px, py, f) { const v = cur, k = unitsPerPx(), X = v[0] + px * k, Y = v[1] + py * k; f = Math.min(Math.max(v[2] * f, 40), 1500) / v[2]; setView([X - px * k * f, Y - py * k * f, v[2] * f, v[3] * f]); }
phone.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('svg.map')) return;
  const r = phone.getBoundingClientRect(); fingers.set(e.pointerId, [e.clientX - r.left, e.clientY - r.top]);
  pan = { x: e.clientX, y: e.clientY, v: cur.slice(), moved: false, d0: null };
  if (fingers.size === 2) { const [a, b] = [...fingers.values()]; pan.d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); pan.mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; pan.w0 = cur[2]; }
});
addEventListener('pointermove', (e) => {
  if (!pan || (press && press.held)) return;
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
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches && !g.classList.contains('panel')) g.style.transform = `perspective(500px) rotateY(${(x - 0.5) * 10}deg) rotateX(${-(y - 0.5) * 8}deg) scale(${g.classList.contains('seg') ? 1.03 : 1.08})`;
  const up = () => { g.classList.remove('down'); g.style.transform = ''; removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
}
fresh();
const h = location.hash.slice(1); if (h === 'set' || h === 'check') setMode(h);
new ResizeObserver(() => { cur = null; render(); }).observe(phone);
}
