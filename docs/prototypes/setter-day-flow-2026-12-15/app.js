// The setting day as agreed with the owner on 2026-12-15 (docs/superpowers/specs/2026-12-15-setter-day-flow-design.md).
// Three moments: morning strip, setting from the bank, end-of-day check and publish. Map look follows the calmer
// direction mock (docs/prototypes/setter-day-directions-2026-12-15 on claude/setter-feel).
{
// ---- walls: spots sit evenly along the line through each zone's climbs, in wall order ----
for (const w of WALLS) {
  const p = w.pins; if (p.length < 2) continue;
  let A = p[0], B = p[1], best = -1;
  for (const a of p) for (const b of p) { const d = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2; if (d > best) { best = d; A = a; B = b; } }
  if (A[0] > B[0]) [A, B] = [B, A];
  const ax = [B[0] - A[0], B[1] - A[1]], pr = (q) => (q[0] - A[0]) * ax[0] + (q[1] - A[1]) * ax[1];
  const path = [...p].sort((a, b) => pr(a) - pr(b)).filter((q, i, arr) => !i || Math.hypot(q[0] - arr[i - 1][0], q[1] - arr[i - 1][1]) > 3);
  const seg = path.slice(1).map((q, i) => Math.hypot(q[0] - path[i][0], q[1] - path[i][1])), L = seg.reduce((a, b) => a + b, 0);
  w.pins = p.map((_, i) => { let t = (L * (i + 0.5)) / p.length, j = 0; while (j < seg.length - 1 && t > seg[j]) t -= seg[j++]; const f = seg[j] ? t / seg[j] : 0; return [path[j][0] + (path[j + 1][0] - path[j][0]) * f, path[j][1] + (path[j + 1][1] - path[j][1]) * f]; });
}
for (const w of WALLS) { const xs = w.pins.map((p) => p[0]), ys = w.pins.map((p) => p[1]); w.pb = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; w.la = [Math.min(...xs) - 4, Math.min(...ys) - 16]; }
const W = WALLS, byId = Object.fromEntries(W.map((w) => [w.id, w])), byName = Object.fromEntries(W.map((w) => [w.name, w.id]));
const FAM = { t: '#5FB8A6', s: '#6FA6CC', p: '#E6E6EA' };
const C = { red: '#E5484D', orange: '#F2620F', yellow: '#F7E23B', pink: '#F27FB8', blue: '#3E8BF0', green: '#35C27A', purple: '#9B6BFF', black: '#1B1B1F', white: '#F2F2F3' };
const WARM = ['red', 'orange', 'yellow', 'pink'], COOL = ['blue', 'green', 'purple'], NEUT = ['black', 'white'];
const GR = Array.from({ length: 14 }, (_, i) => 'V' + i);
const WT = [6, 10, 13, 14, 13, 11, 9, 7, 5, 3, 2, 1, 0.45, 0.15]; // the gym's curve, V0 to V13
const S = [['You', '#D9CFB4', 'Max Tran'], ['JR', '#8FA7C9', 'Juliana Reyes'], ['DK', '#C9A38F', 'Dev Kapoor'], ['AL', '#9CC29A', 'Ana Lima'], ['TS', '#C59BC2', 'Tom Saito'], ['MP', '#C2BE8F', 'Mia Park'], ['CN', '#8FC2BD', 'Cole Nash'], ['RB', '#B0A0D6', 'Rae Brooks']];
const HEAD = 'Juliana Reyes';
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const num = (id) => (byId[id].name.match(/(\d+)$/) || [, byId[id].name[0]])[1];
const AGE = { 'Hummingbird 9': 7, 'Hummingbird 10': 7, 'Comp Wall 16': 6, 'Hummingbird 11': 5, 'Arch 2': 5, 'Wave Wall 4': 5, 'Comp Wall 15': 4, 'Geo 21': 4, 'Hummingbird 7': 3, 'Arch 3': 3 };
const ageOf = (id) => AGE[byId[id].name] ?? 1 + (byId[id].n % 3);
const CREW = 8, PER = 4;

// ---- the gym's climbs, seeded so every visit looks the same ----
let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const TOTAL = W.reduce((n, w) => n + w.pins.length, 0);
const TARGET = (() => { const sum = WT.reduce((a, b) => a + b), raw = WT.map((v) => (v / sum) * TOTAL), t = raw.map(Math.floor); let left = TOTAL - t.reduce((a, b) => a + b, 0); raw.map((v, i) => [v - t[i], i]).sort((a, b) => b[0] - a[0]).slice(0, left).forEach(([, i]) => t[i]++); return t; })();
let Z = {}, st = {};
function fresh() {
  seed = 11;
  const grades = TARGET.flatMap((n, g) => Array(n).fill(g)); for (let i = grades.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [grades[i], grades[j]] = [grades[j], grades[i]]; }
  let k = 0; Z = {};
  for (const w of W) Z[w.id] = { state: 'live', old: w.pins.map((p, i) => ({ g: grades[k++], c: (i % 2 ? COOL.concat(NEUT) : WARM)[Math.floor(rnd() * (i % 2 ? 5 : 4))], x: p[0], y: p[1] })), spots: [] };
  // last week a great V5 stayed a V5 (the curve wanted a V6): the gym is one V6 short, one V5 over
  const kept = Z[byName['Arch 3']].old.find((o) => o.g === 6) ?? Z[byName['Arch 3']].old[0]; kept.g = 5;
  st = { focus: null, sel: null, sheet: null, confirm: null, high: false, msg: '', toast: '', pick: new Set(), published: null, held: [], gone: null };
}
const P = (o, x, y) => ({ o, g: null, c: null, done: false, x, y, fill: false });
function strip(id) { Z[id].state = 'stripped'; Z[id].spots = byId[id].pins.map((p) => P(null, p[0], p[1])); }
const isToday = (id) => Z[id].state === 'stripped' || Z[id].spots.length > 0;
const today = () => W.map((w) => w.id).filter(isToday);
const all = () => Object.entries(Z).flatMap(([w, z]) => z.spots.map((s, i) => ({ w, i, s })));
// ---- the bank: the gym against its curve, live from what is up and what is set today ----
function bank() {
  const liveOld = Array(14).fill(0), set = Array(14).fill(0);
  for (const z of Object.values(Z)) { if (z.state === 'live') z.old.forEach((o) => liveOld[o.g]++); z.spots.forEach((s) => s.g != null && set[s.g]++); }
  const plan = TARGET.map((t, g) => Math.max(0, t - liveOld[g]));
  return { plan, set, left: plan.map((p, g) => Math.max(0, p - set[g])), over: plan.map((p, g) => Math.max(0, set[g] - p)) };
}
const sumOf = (a) => a.reduce((x, y) => x + y, 0);
function shortest(b) { let best = 0; b.left.forEach((v, g) => { if (v > b.left[best]) best = g; }); return best; }
function paintFromBank(s, i) { const b = bank(); s.g = shortest(b); s.c = (i % 2 ? COOL : WARM)[Math.floor(rnd() * 3)]; }

// ---- scenes ----
const SCENES = [
  ['morning', 'Morning', 'Strip once the holds are off', [
    'The crew has pulled the holds. Tap Strip zones (top right).',
    'The oldest zones are already ticked, enough for 8 setters × 4. Untick or add one: the count follows.',
    'Strip. The old climbs leave the map and the zones open as empty spots.',
    'You can also tap any wall on the map and strip it from its own card.'],
    'Only the lead normally does this. The zones open with as many spots as climbs came off; that is a starting point, not a limit.'],
  ['setting', 'Setting', 'Take spots, set from the bank', [
    'Tap zone 10 (or its wall) to zoom in. Other setters already hold fours.',
    'Take four. Tap one of your spots: the tray shows grades still in the bank with how many are left.',
    'Pick any grade. One the bank didn’t ask for says “over plan” and still goes through. V11+ opens V11 to V13.',
    'Hold one of your boulders, then slide it onto another of yours to swap, or onto an open spot to move it.',
    'Tap a live wall (try 11) and Add a boulder for a fill-in.',
    'Tap Bank (top right) for the curve: set against still needed.'],
    'A plain drag would move the map; only a hold lifts a boulder. Warm next to warm gets one amber line, never a block.'],
  ['end', 'End of day', 'Tick off, then publish', [
    'Tap Today (top left) for the day check.',
    'Tick the boulders that are finished, or Tick all on a zone.',
    'Publish day puts up everything ticked. The rest is held back.',
    'Held-back boulders stay at the top of the check and remind their setter and the head setters every morning until they go up.'],
    'Nothing here blocks Publish. Empty spots are dropped; next week’s bank catches up the curve.'],
];
let scene = (location.hash || '#morning').slice(1); if (!SCENES.some((s) => s[0] === scene)) scene = 'morning';
function setScene(name) {
  scene = name; fresh(); cur = null;
  if (name === 'morning') { suggest(); return; }
  ['Hummingbird 9', 'Hummingbird 10', 'Comp Wall 16'].forEach((n) => strip(byName[n]));
  const hold = (n, who) => { const sp = Z[byName[n]].spots; who.forEach((o, k) => { for (let i = k * PER; i < k * PER + PER && i < sp.length; i++) sp[i].o = o; }); };
  hold('Hummingbird 9', [1, 2, 3]); hold('Hummingbird 10', [4, 5]); hold('Comp Wall 16', [6]);
  for (const { s, i } of all()) if (s.o != null && rnd() < 0.75) paintFromBank(s, i);
  const h10 = Z[byName['Hummingbird 10']].spots; Object.assign(h10[2], { g: 3, c: 'orange' }); Object.assign(h10[3], { g: 2, c: 'red' });
  if (name === 'end') {
    hold('Hummingbird 10', [4, 5, 0]); hold('Hummingbird 9', [1, 2, 3, 7]); hold('Comp Wall 16', [6]);
    for (const { s, i } of all()) if (s.o != null && s.g == null) paintFromBank(s, i);
    const h11 = Z[byName['Hummingbird 11']]; const a = h11.old[4], b = h11.old[5]; h11.spots.push({ ...P(7, (a.x + b.x) / 2, (a.y + b.y) / 2 - 1), fill: true }); paintFromBank(h11.spots[0], 1);
    let n = 0; for (const { s } of all()) if (s.g != null) s.done = ++n % 7 !== 0 && s.o !== 0; // most ticked; yours and a few others not yet
    Z[byName['Hummingbird 10']].spots.filter((s) => s.o === 0).slice(0, 3).forEach((s) => (s.done = true));
  }
}
function suggest() { // oldest first until the crew's day is covered
  st.pick = new Set(); let n = 0;
  for (const w of [...W].sort((a, b) => ageOf(b.id) - ageOf(a.id))) { if (n >= CREW * PER) break; st.pick.add(w.id); n += w.pins.length; }
}

// ---- map ----
let cur = null;
function frame(ids, pw, ph, bottom) {
  const one = ids.length === 1;
  let b = ids.reduce((b, id) => { const w = byId[id], q = one ? w.pb : w.bb; return [Math.min(b[0], q[0] - 14), Math.min(b[1], q[1] - 18), Math.max(b[2], q[2] + 14), Math.max(b[3], q[3] + 14)]; }, [1e9, 1e9, -1e9, -1e9]);
  const mw = one ? 110 : 230; if (b[2] - b[0] < mw) { const c = (b[0] + b[2]) / 2; b[0] = c - mw / 2; b[2] = c + mw / 2; }
  const pad = 22; b = [b[0] - pad, b[1] - pad - 50 * ((b[3] - b[1]) / ph), b[2] + pad, b[3] + pad];
  let w = b[2] - b[0], h = b[3] - b[1]; const avail = ph - bottom;
  if (w / pw > h / avail) h = (w / pw) * avail; else w = (h / avail) * pw;
  const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
  return [cx - w / 2, cy - h / 2, w, (h * ph) / avail];
}
const gymIds = () => W.map((w) => w.id);
function zonePins(ids, k) {
  const Pn = ids.map((id) => { const p = byId[id].pins, n = p.length; return { id, x: p.reduce((a, q) => a + q[0], 0) / n, y: p.reduce((a, q) => a + q[1], 0) / n - 10 * k }; });
  const R = 30 * k;
  for (let it = 0; it < 40; it++) for (const a of Pn) for (const b of Pn) { if (a === b) continue; const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01; if (d < R) { const m = (R - d) / 2; a.x -= (dx / d) * m; a.y -= (dy / d) * m; b.x += (dx / d) * m; b.y += (dy / d) * m; } }
  return Pn;
}
const warmAt = (id, i) => { const sp = Z[id].spots, s = sp[i]; return s && WARM.includes(s.c) ? [sp[i - 1], sp[i + 1]].filter((q) => q && WARM.includes(q.c)) : []; };
function mapSVG(o) {
  const k = Math.max(o.vb[2] / o.pw, o.vb[3] / o.ph), f = st.focus;
  let s = `<svg class="map" id="map" viewBox="${(cur ?? o.vb).join(' ')}" preserveAspectRatio="xMidYMid meet">`;
  for (const w of [...W].sort((a, b) => a.bb[3] - b.bb[3])) {
    const lit = isToday(w.id), on = f === w.id, picked = st.sheet === 'strip' && st.pick.has(w.id);
    const op = on ? 1 : f ? 0.3 : scene === 'morning' ? (picked ? 1 : 0.55) : lit ? 1 : 0.4;
    s += `<g opacity="${op}" data-wall="${w.id}" style="cursor:pointer">`;
    for (const [d, sh] of w.faces) s += `<path d="${d}" fill="hsl(240 4% ${(on ? 24 : 17) + sh * 16}%)" stroke="#0e0e10" stroke-width="${0.6 * k}"/>`;
    s += `<path d="${w.cap}" fill="${picked ? FAM[w.f] + '55' : '#2b2b31'}" stroke="${on ? '#f2f2f3' : FAM[w.f]}" stroke-width="${(on ? 2.6 : picked ? 3 : 2) * k}" stroke-linejoin="round"/></g>`;
  }
  if (f) s += zoneMarks(f, k);
  const pinned = today().filter((id) => id !== f);
  if (!f || scene !== 'morning') for (const p of zonePins(pinned, k)) {
    const r = 13 * k, z = Z[p.id], n = z.state === 'stripped' ? `${z.spots.filter((q) => q.g != null).length}/${z.spots.length}` : '';
    s += `<g data-wall="${p.id}" style="cursor:pointer" opacity="${f ? 0.75 : 1}"><circle cx="${p.x}" cy="${p.y}" r="${r + 8 * k}" fill="transparent"/><circle cx="${p.x}" cy="${p.y}" r="${r}" fill="rgb(28 28 33 / .92)" stroke="rgb(255 255 255 / .38)" stroke-width="${0.8 * k}"/><text x="${p.x}" y="${p.y + 4.3 * k}" text-anchor="middle" font-size="${12.5 * k}" font-weight="600" fill="#f2f2f3">${num(p.id)}</text>${n && !f ? `<text x="${p.x}" y="${p.y + r + 12 * k}" text-anchor="middle" font-size="${10.5 * k}" fill="#c9c8cf" style="paint-order:stroke" stroke="#121214" stroke-width="${3 * k}">${n}</text>` : ''}</g>`;
  }
  return s + '</svg>';
}
function zoneMarks(id, k) {
  const z = Z[id]; let s = '';
  if (z.state === 'live') z.old.forEach((o, i) => { s += `<circle class="${st.gone === id ? 'gone' : ''}" cx="${o.x}" cy="${o.y}" r="${4.2 * k}" fill="${C[o.c]}" stroke="${o.c === 'black' ? 'rgb(255 255 255 / .7)' : '#121214'}" stroke-width="${1 * k}" opacity=".9"/>`; });
  // one amber line between warm neighbours
  z.spots.forEach((q, i) => { const n = z.spots[i + 1]; if (n && WARM.includes(q.c) && WARM.includes(n.c)) s += `<line x1="${q.x}" y1="${q.y + 13 * k}" x2="${n.x}" y2="${n.y + 13 * k}" stroke="#ffb020" stroke-width="${2.2 * k}" stroke-linecap="round"/>`; });
  z.spots.forEach((q, i) => (s += chip(id, i, k)));
  // who holds what: one initials badge over each run of a holder's spots
  z.spots.forEach((q, i) => { if (q.o == null || (z.spots[i - 1] && z.spots[i - 1].o === q.o && !q.fill)) return; const r = 8.5 * k, y = q.y - 20 * k; s += `<g pointer-events="none"><circle cx="${q.x}" cy="${y}" r="${r}" fill="${S[q.o][1]}" stroke="#121214" stroke-width="${1.2 * k}"/><text x="${q.x}" y="${y + 3.3 * k}" text-anchor="middle" font-size="${(q.o === 0 ? 7.5 : 8.5) * k}" font-weight="700" fill="#121214">${S[q.o][0]}</text></g>`; });
  return s;
}
function chip(id, i, k) {
  const q = Z[id].spots[i], sel = st.sel && st.sel.w === id && st.sel.i === i, lift = st.lift && st.lift.w === id && st.lift.i === i;
  const set = q.g != null, cw = (set ? 28 : 21) * k, ch = (set ? 19 : 14) * k, rx = (set ? 6 : 5) * k, x = q.x, y = q.y;
  let s = `<g data-spot="${id}:${i}" class="${st.born === id ? 'born' : ''} ${lift ? 'lift' : ''}" style="cursor:pointer;animation-delay:${i * 30}ms"><rect x="${x - 17 * k}" y="${y - 15 * k}" width="${34 * k}" height="${30 * k}" fill="transparent"/>`;
  const ring = sel ? '#f2f2f3' : '#121214', rw = (sel ? 2.4 : 1.4) * k;
  s += `<rect x="${x - cw / 2 - rw}" y="${y - ch / 2 - rw}" width="${cw + 2 * rw}" height="${ch + 2 * rw}" rx="${rx + rw}" fill="${ring}"/>`;
  if (set) {
    const dark = q.c === 'black' || q.c === 'purple';
    s += `<rect x="${x - cw / 2}" y="${y - ch / 2}" width="${cw}" height="${ch}" rx="${rx}" fill="${C[q.c]}"/>${q.c === 'black' ? `<rect x="${x - cw / 2 + 0.7 * k}" y="${y - ch / 2 + 0.7 * k}" width="${cw - 1.4 * k}" height="${ch - 1.4 * k}" rx="${rx}" fill="none" stroke="rgb(255 255 255 / .6)" stroke-width="${1.1 * k}"/>` : ''}<text x="${x}" y="${y + 4.2 * k}" text-anchor="middle" font-size="${11.5 * k}" font-weight="650" fill="${dark ? '#fff' : '#16141c'}">${GR[q.g]}</text>`;
    if (q.done) s += `<circle cx="${x + cw / 2}" cy="${y - ch / 2}" r="${4.6 * k}" fill="#f2f2f3" stroke="#121214" stroke-width="${1 * k}"/><path d="M${x + cw / 2 - 2.2 * k} ${y - ch / 2}l${1.6 * k} ${1.6 * k} ${2.8 * k} -${3 * k}" fill="none" stroke="#121214" stroke-width="${1.3 * k}" stroke-linecap="round"/>`;
  } else s += `<rect x="${x - cw / 2}" y="${y - ch / 2}" width="${cw}" height="${ch}" rx="${rx}" fill="${q.o == null ? '#2a2a31' : '#43434c'}"/>`;
  return s + '</g>';
}

// ---- docks and sheets ----
const ini = (id) => { const os = [...new Set(Z[id].spots.map((q) => q.o).filter((o) => o != null))]; return `<span class="ini">${os.map((o) => `<i style="background:${S[o][1]}">${S[o][0]}</i>`).join('')}</span>`; };
function curveHTML(b) {
  const top = 11, mx = Math.max(...b.plan.slice(0, top).map((v, g) => Math.max(v, b.set[g])), 1), H = 60;
  return `<div class="curve" role="group" aria-label="Grades: set against still needed">${GR.slice(0, top).map((g, i) => {
    const need = b.left[i], over = b.over[i], th = Math.max(3, (b.plan[i] / mx) * H), fh = (Math.min(b.set[i], b.plan[i]) / mx) * H, oh = (over / mx) * H;
    return `<div class="col ${over ? 'over' : ''}" aria-label="${g}: ${b.set[i]} set of ${b.plan[i]}"><span class="num">${over ? '+' + over : need || ''}</span><span class="stack" style="height:${H}px">${oh ? `<span class="ov" style="height:${oh}px"></span>` : ''}<span class="trk" style="height:${th}px"><span class="fil" style="height:${fh}px"></span></span></span><span class="gx">${g}</span></div>`;
  }).join('')}</div><div class="key"><span><i class="k1"></i>Set</span><span><i class="k2"></i>Still needed (number above)</span>${b.over.some((v) => v) ? '<span><i class="k3"></i>Over plan</span>' : ''}</div>`;
}
function tray() {
  const { w, i } = st.sel, q = Z[w].spots[i], b = bank();
  const range = st.high ? [11, 12, 13] : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const gb = (g) => { const left = b.left[g] + (q.g === g ? 1 : 0); return `<button data-g="${g}" class="${q.g === g ? 'on' : ''} ${left ? '' : 'none'}" aria-label="${GR[g]}${left ? `, ${left} left in the bank` : ''}">${GR[g]}${left ? `<b>${left}</b>` : ''}</button>`; };
  const sw = (c) => `<button class="sw ${c === 'black' ? 'blk' : ''} ${q.c === c ? 'on' : ''}" style="background:${C[c]}" data-c="${c}" aria-label="${c}"></button>`;
  const w2 = warmAt(w, i);
  const line = q.g != null && b.over[q.g] ? `<span class="over">${GR[q.g]}: ${b.over[q.g]} over plan, fine</span>` : w2.length ? `<span class="over">${cap(q.c)} next to ${w2[0].c}: both warm</span>` : `<span>${q.g == null ? 'Numbers are what the bank still needs' : 'Hold it to slide it'}</span>`;
  return `<div class="dock g"><div class="gr">${range.map(gb).join('')}<button class="more" data-high>${st.high ? 'V0–10' : 'V11+'}</button></div>
    <div class="cr">${WARM.map(sw).join('')}<span style="width:4px"></span>${COOL.map(sw).join('')}${NEUT.map(sw).join('')}</div>
    <div class="cap">${line}<span class="acts">${q.g != null ? `<button data-done>${q.done ? 'Not done' : 'Done'}</button>` : ''}<button data-give>Give back</button></span></div></div>`;
}
function zoneDock(id) {
  const z = Z[id], b = bank();
  if (z.state === 'live') {
    if (st.confirm === id) return `<div class="dock g"><div class="zt"><div><h3>Holds all off ${byId[id].name}?</h3><p>${z.old.length} climbs leave the map and the zone opens for setting.</p></div></div><div class="two"><button class="cta sec" data-cancel>Not yet</button><button class="cta" data-strip="${id}">Strip ${z.old.length}</button></div></div>`;
    const fills = z.spots.length ? ` · ${z.spots.length} fill-in` : '';
    return `<div class="dock g"><div class="zt"><div><h3>${byId[id].name}</h3><p>${z.old.length} climbs · up ${ageOf(id)} weeks${fills}</p></div>${ini(id)}</div><div class="two"><button class="cta sec" data-ask="${id}">Strip</button><button class="cta ${scene === 'morning' ? 'sec' : ''}" data-fill="${id}">Add a boulder</button></div></div>`;
  }
  const mine = z.spots.filter((q) => q.o === 0), open = z.spots.filter((q) => q.o == null).length;
  const warm = z.spots.findIndex((q, i) => warmAt(id, i).length && i < z.spots.length - 1 && WARM.includes(z.spots[i + 1]?.c));
  return `<div class="dock g"><div class="zt"><div><h3>${byId[id].name}</h3><p>${open} open of ${z.spots.length}${mine.length ? ` · yours ${mine.filter((q) => q.g != null).length} of ${mine.length} set` : ''}</p></div>${ini(id)}</div>
    ${warm >= 0 ? `<p class="note"><span class="dotw"></span>${cap(z.spots[warm].c)} next to ${z.spots[warm + 1].c}: both warm</p>` : ''}
    ${mine.length ? `<p class="small">Tap one of yours to set it. Hold one, then slide it to move or swap.</p>` : ''}
    <div class="two">${open ? `<button class="cta ${mine.length ? 'sec' : ''}" data-take="${id}">${mine.length ? 'Take four more' : 'Take four'}</button><button class="cta sec" data-one="${id}">Take one</button>` : ''}</div></div>`;
}
function stripSheet() {
  const rows = [...W].sort((a, b) => ageOf(b.id) - ageOf(a.id)).filter((w) => Z[w.id].state === 'live');
  const n = [...st.pick].reduce((a, id) => a + byId[id].pins.length, 0);
  return `<div class="sheet" role="dialog" aria-label="Strip zones"><div class="grab"></div><h3>Strip zones</h3><p class="lead">Once the holds are off. Oldest first; the ticked ones cover ${CREW} setters × ${PER}.</p>
    ${rows.map((w) => `<button class="rowz" data-pick="${w.id}"><span class="ck ${st.pick.has(w.id) ? 'on' : ''}">${st.pick.has(w.id) ? '✓' : ''}</span><span class="nm">${w.name}<small>${w.pins.length} climbs · up ${ageOf(w.id)} weeks</small></span></button>`).join('')}
    <div class="stick"><button class="cta" data-stripall ${st.pick.size ? '' : 'disabled'}>Strip ${st.pick.size} zone${st.pick.size === 1 ? '' : 's'} · ${n} climbs</button><p class="small" style="text-align:center">${n} spots open for a crew of ${CREW} (about ${CREW * PER})</p></div></div>`;
}
function bankSheet() {
  const b = bank();
  return `<div class="sheet" role="dialog" aria-label="Bank"><div class="grab"></div><h3>Today’s bank</h3><p class="lead">What the gym is short of against its curve, counting every live climb. Last week’s kept V5 is why there is an extra V6 here.</p>
    <div class="sum"><b>${sumOf(b.set)}</b><span>set of ${sumOf(b.plan)} · ${sumOf(b.left)} still needed${sumOf(b.over) ? ` · ${sumOf(b.over)} over` : ''}</span></div>${curveHTML(b)}
    <p class="small">V11 to V13: ${[11, 12, 13].map((g) => `${GR[g]} ${b.set[g]}/${b.plan[g]}`).join(' · ')}</p><button class="cta sec" data-close>Close</button></div>`;
}
function daySheet() {
  const b = bank(), set = all().filter((x) => x.s.g != null), open = all().filter((x) => x.s.g == null), todo = set.filter((x) => !x.s.done && !x.s.up);
  const warmPairs = today().flatMap((id) => Z[id].spots.map((q, i) => [id, i]).filter(([id, i]) => i < Z[id].spots.length - 1 && WARM.includes(Z[id].spots[i].c) && WARM.includes(Z[id].spots[i + 1].c)));
  const row = ({ w, i, s }, act) => `<div class="rowz"><span class="chip" style="background:${C[s.c]};color:${s.c === 'black' || s.c === 'purple' ? '#fff' : '#16141c'};${s.c === 'black' ? 'box-shadow:inset 0 0 0 1.2px rgb(255 255 255/.6)' : ''}">${GR[s.g]}</span><span class="nm">${byId[w].name}${s.fill ? ' · fill-in' : ''}<small>${S[s.o][2]}</small></span>${act}</div>`;
  if (st.published) {
    const held = st.held.filter((x) => !x.s.up);
    return `<div class="sheet" role="dialog" aria-label="Day check"><div class="grab"></div><h3>Published</h3><p class="lead">${st.published} boulders are live for climbers.</p>
      ${held.length ? `<p class="sec-h">Held back · ${held.length}</p><p class="small" style="margin-top:0">Each setter and the head setters were told. They get a reminder every morning until it goes up.</p>${held.map((x) => row(x, x.s.done ? `<button class="text" data-up="${x.w}:${x.i}">Put it up</button>` : `<button class="ck" data-tick="${x.w}:${x.i}" aria-label="Tick off"></button>`)).join('')}` : '<p class="small">Nothing held back. The whole set is confirmed.</p>'}
      <button class="cta sec" data-close>Close</button></div>`;
  }
  const zones = today().filter((id) => Z[id].spots.some((q) => q.g != null && !q.done));
  return `<div class="sheet" role="dialog" aria-label="Day check"><div class="grab"></div><h3>Today</h3>
    <div class="sum"><b>${set.length}</b><span>set of ${sumOf(b.plan)} · ${set.length - todo.length} ticked off</span></div>
    ${todo.length ? `<p class="sec-h">Not ticked off · ${todo.length}</p>${zones.map((id) => { const xs = todo.filter((x) => x.w === id); return xs.map((x) => row(x, `<button class="ck" data-tick="${x.w}:${x.i}" aria-label="Tick off"></button>`)).join('') + (xs.length > 1 ? `<button class="text" data-tickzone="${id}">Tick all ${xs.length} on ${byId[id].name}</button>` : ''); }).join('')}` : '<p class="sec-h">Every boulder is ticked off</p>'}
    <p class="sec-h">Worth a look</p><div class="lines">
      <p>${open.length ? `${open.length} empty spot${open.length > 1 ? 's' : ''}, dropped when you publish` : 'No empty spots'}</p>
      <p>${b.left.some((v) => v) ? `Short: ${b.left.map((v, g) => (v ? `${GR[g]} ${v}` : '')).filter(Boolean).join(', ')}` : 'Curve covered'}${b.over.some((v) => v) ? ` · Over: ${b.over.map((v, g) => (v ? `${GR[g]} +${v}` : '')).filter(Boolean).join(', ')}` : ''}</p>
      ${warmPairs.length ? `<p><span class="dotw"></span>${warmPairs.length} warm pair${warmPairs.length > 1 ? 's' : ''} side by side</p>` : ''}</div>
    ${curveHTML(b)}
    <div class="stick"><button class="cta" data-publish>Publish day${todo.length ? ` · ${set.length - todo.length} ticked` : ''}</button>${todo.length ? `<p class="small" style="text-align:center">The ${todo.length} not ticked off are held back, not lost.</p>` : ''}</div></div>`;
}
function dock() {
  if (st.sheet === 'strip') return stripSheet();
  if (st.sheet === 'bank') return bankSheet();
  if (st.sheet === 'day') return daySheet();
  if (st.sel) return tray();
  if (st.focus) return zoneDock(st.focus);
  const msg = st.msg || (scene === 'morning' ? (today().length ? 'Tap a zone to open it' : 'Holds off? Strip zones, top right') : 'Tap a zone to open it');
  return `<div class="hint g">${msg}</div>`;
}
function header() {
  const b = bank();
  const left = st.focus ? `<button class="pill g" data-back>‹ ${scene === 'end' ? 'Today' : 'Gym'}</button>` : `<button class="pill g" data-day>Today${today().length ? ` <small>${all().filter((x) => x.s.g != null).length}/${sumOf(b.plan)}</small>` : ''}</button>`;
  const right = scene === 'morning' && !today().length ? `<button class="pill g" data-openstrip>Strip zones</button>` : `<button class="pill g" data-bank>Bank <small>${sumOf(b.left)} left</small></button>`;
  return `<div class="hdr">${left}${right}</div>`;
}

// ---- render ----
const phone = document.getElementById('phone'), notes = document.getElementById('notes'), seg = document.getElementById('scenes');
function bottomFor() { return st.sheet ? 0.62 * phone.clientHeight : st.sel ? 200 : st.focus ? 190 : 70; }
function target(pw, ph) { const ids = st.focus ? [st.focus] : scene === 'morning' || !today().length ? gymIds() : today(); return frame(ids, pw, ph, bottomFor()); }
function render() {
  const pw = phone.clientWidth, ph = phone.clientHeight;
  seg.innerHTML = SCENES.map(([id, n]) => `<button data-scene="${id}" aria-pressed="${id === scene}">${n}</button>`).join('');
  const sc = SCENES.find((x) => x[0] === scene);
  notes.innerHTML = `<h2>${sc[2]}</h2><ol>${sc[3].map((t) => `<li>${t}</li>`).join('')}</ol><p class="k">${sc[4]}</p>
    <h2 style="margin-top:24px">Every gesture answers</h2><p>Tap anything for what you can do with it. Press and hold a boulder, a spot or a wall for what it is; keep holding and slide to move one of yours. Nothing is refused: the curve, warm pairs and empty spots are shown, never enforced.</p>
    <p class="k">Sample crew and grades. Walls and climb positions are Silver Street’s. Your initials badge is “You”.</p>`;
  phone.innerHTML = mapSVG({ vb: target(pw, ph), pw, ph }) + header() + dock() + (st.toast ? `<div class="toast">${st.toast}</div>` : '');
  glide();
}
function glide() {
  const svg = document.getElementById('map'); if (!svg) return;
  const tgt = target(svg.clientWidth, svg.clientHeight), from = cur ?? tgt; cur = tgt;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || from.every((v, i) => Math.abs(v - tgt[i]) < 0.5)) return svg.setAttribute('viewBox', tgt.join(' '));
  const t0 = performance.now(), D = 520, ease = (t) => 1 - (1 - t) ** 3;
  const step = (now) => { const t = Math.min(1, (now - t0) / D), e = ease(t); svg.setAttribute('viewBox', from.map((v, i) => v + (tgt[i] - v) * e).join(' ')); if (t < 1 && svg.isConnected) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
let toastT; const toast = (t) => { st.toast = t; clearTimeout(toastT); toastT = setTimeout(() => { st.toast = ''; render(); }, 2400); };

// ---- actions ----
function takeFour(id) { const open = Z[id].spots.map((q, i) => (q.o == null ? i : -1)).filter((i) => i >= 0).slice(0, PER); open.forEach((i) => (Z[id].spots[i].o = 0)); st.focus = id; toast(`Took ${open.length} spots on ${byId[id].name}`); }
function takeOne(id, i) { const j = i ?? Z[id].spots.findIndex((q) => q.o == null); if (j < 0) return; Z[id].spots[j].o = 0; st.focus = id; st.sel = { w: id, i: j }; }
function doStrip(ids) {
  st.gone = ids.length === 1 ? ids[0] : null; st.confirm = null; render();
  setTimeout(() => { ids.forEach(strip); st.gone = null; st.born = ids.length === 1 ? ids[0] : null; st.sheet = null; st.pick = new Set(); toast(`Stripped ${ids.length} zone${ids.length > 1 ? 's' : ''}. ${ids.reduce((n, id) => n + Z[id].spots.length, 0)} spots open`); render(); setTimeout(() => (st.born = null), 900); }, ids.length === 1 ? 480 : 0);
}
function fillIn(id) {
  const z = Z[id], i = Math.max(1, Math.floor(z.old.length / 2)), a = z.old[i - 1], b = z.old[i];
  z.spots.push({ ...P(0, (a.x + b.x) / 2, (a.y + b.y) / 2 - 1), fill: true }); st.sel = { w: id, i: z.spots.length - 1 }; st.focus = id;
}
function giveBack(w, i) {
  const z = Z[w];
  if (z.spots[i].fill) z.spots.splice(i, 1); else Object.assign(z.spots[i], { o: null, g: null, c: null, done: false });
  st.sel = null; toast('Given back. Its grade is back in the bank');
}
document.addEventListener('click', (e) => {
  if (suppress) { suppress = false; if (!e.target.closest('.card [data-act]')) return; }
  const act = e.target.closest('[data-act]');
  if (act) { const [k, w, i] = act.dataset.act.split(':'); document.querySelector('.card')?.remove();
    if (k === 'one') takeOne(w, i != null ? +i : undefined); else if (k === 'four') takeFour(w); else if (k === 'edit') { st.focus = w; st.sel = { w, i: +i }; } else if (k === 'give') giveBack(w, +i); else if (k === 'zoom') { st.focus = w; st.sel = null; } else if (k === 'strip') { st.focus = w; st.confirm = w; } else if (k === 'fill') fillIn(w);
    render(); return; }
  const el = e.target.closest('[data-scene],[data-wall],[data-spot],[data-g],[data-c],[data-high],[data-give],[data-done],[data-take],[data-one],[data-ask],[data-cancel],[data-strip],[data-fill],[data-openstrip],[data-pick],[data-stripall],[data-bank],[data-day],[data-close],[data-back],[data-tick],[data-tickzone],[data-publish],[data-up]');
  if (!el) { if (e.target.closest('#phone') && !e.target.closest('.sheet,.dock')) { if (st.sel) st.sel = null; else if (st.focus && !e.target.closest('svg [data-wall]')) { st.focus = null; st.confirm = null; } render(); } return; }
  const d = el.dataset; st.msg = '';
  if (d.scene) { history.replaceState(null, '', '#' + d.scene); setScene(d.scene); }
  else if (d.wall) { if (st.sheet === 'strip') { st.pick.has(d.wall) ? st.pick.delete(d.wall) : st.pick.add(d.wall); } else { st.focus = d.wall; st.sel = null; st.confirm = null; st.sheet = null; } }
  else if (d.spot) tapSpot(...d.spot.split(':'));
  else if (d.g != null && st.sel) { const q = Z[st.sel.w].spots[st.sel.i]; q.g = +d.g; if (!q.c) { st.msg = ''; } }
  else if (d.c && st.sel) { const { w, i } = st.sel, q = Z[w].spots[i]; q.c = d.c; if (q.g == null) q.g = shortest(bank()); st.sel = null; st.high = false; const w2 = warmAt(w, i); toast(w2.length ? `${cap(q.c)} next to ${w2[0].c}: both warm` : `${GR[q.g]} ${q.c} set`); }
  else if (d.high !== undefined) st.high = !st.high;
  else if (d.give !== undefined && st.sel) giveBack(st.sel.w, st.sel.i);
  else if (d.done !== undefined && st.sel) { const q = Z[st.sel.w].spots[st.sel.i]; q.done = !q.done; st.sel = null; toast(q.done ? 'Ticked off' : 'Not done'); }
  else if (d.take) takeFour(d.take);
  else if (d.one) takeOne(d.one);
  else if (d.ask) st.confirm = d.ask;
  else if (d.cancel !== undefined) st.confirm = null;
  else if (d.strip) return doStrip([d.strip]);
  else if (d.fill) fillIn(d.fill);
  else if (d.openstrip !== undefined) { st.sheet = 'strip'; st.focus = null; if (!st.pick.size) suggest(); }
  else if (d.pick) st.pick.has(d.pick) ? st.pick.delete(d.pick) : st.pick.add(d.pick);
  else if (d.stripall !== undefined) return doStrip([...st.pick]);
  else if (d.bank !== undefined) { st.sheet = st.sheet === 'bank' ? null : 'bank'; st.sel = null; }
  else if (d.day !== undefined) { st.sheet = st.sheet === 'day' ? null : 'day'; st.sel = null; st.focus = null; }
  else if (d.close !== undefined) st.sheet = null;
  else if (d.back !== undefined) { st.focus = null; st.sel = null; st.confirm = null; }
  else if (d.tick) { const [w, i] = d.tick.split(':'); Z[w].spots[+i].done = true; }
  else if (d.tickzone) Z[d.tickzone].spots.forEach((q) => q.g != null && (q.done = true));
  else if (d.publish !== undefined) { const set = all().filter((x) => x.s.g != null); set.forEach((x) => { if (x.s.done) x.s.up = true; }); for (const id of today()) Z[id].spots = Z[id].spots.filter((q) => q.g != null); st.published = set.filter((x) => x.s.done).length; st.held = all().filter((x) => !x.s.up); }
  else if (d.up) { const [w, i] = d.up.split(':'); Z[w].spots[+i].up = true; st.published++; toast(`${GR[Z[w].spots[+i].g]} on ${byId[w].name} is up`); }
  render();
});
function tapSpot(w, i) {
  i = +i; const q = Z[w].spots[i];
  if (q.o == null) { st.msg = ''; st.focus = w; st.sel = null; return toast('Open spot. Take four, or Take one'); }
  if (q.o !== 0) return toast(`${S[q.o][2]}’s ${q.g != null ? GR[q.g] : 'spot'}`);
  st.focus = w; st.sel = st.sel && st.sel.w === w && st.sel.i === i ? null : { w, i }; st.high = false;
}
// ---- hold for details; keep holding and slide to move one of yours ----
let press = null, suppress = false;
const spotAt = (el) => { const [w, i] = el.dataset.spot.split(':'); return { w, i: +i, s: Z[w].spots[+i] }; };
function card(el, x, y) {
  const r = phone.getBoundingClientRect(); let h = '';
  if (el.dataset.spot) {
    const { w, i, s } = spotAt(el), z = byId[w], nb = [Z[w].spots[i - 1], Z[w].spots[i + 1]].filter((q) => q && q.c);
    h = `<b>${s.g != null ? `${GR[s.g]} · ${cap(s.c)}` : 'Empty spot'}</b><p>${z.name} · ${i + 1} of ${Z[w].spots.length}, left to right${s.fill ? ' · fill-in' : ''}</p><p>${s.o == null ? 'Nobody has it yet' : s.o === 0 ? 'Yours' : `${S[s.o][2]}’s`}${nb.length ? ` · next to ${nb.map((q) => q.c).join(' and ')}` : ''}${s.done ? ' · ticked off' : ''}</p>
      <div class="acts">${s.o == null ? `<button data-act="one:${w}:${i}">Take this one</button><button data-act="four:${w}">Take four</button>` : s.o === 0 ? `<button data-act="edit:${w}:${i}">Grade and colour</button><button data-act="give:${w}:${i}">Give back</button>` : ''}</div>${s.o === 0 && s.g != null ? '<p class="k">Keep holding and slide to move it</p>' : ''}`;
  } else {
    const w = el.dataset.wall, z = Z[w];
    h = `<b>${byId[w].name}</b><p>${z.state === 'live' ? `${z.old.length} live climbs · up ${ageOf(w)} weeks` : `${z.spots.filter((q) => q.o == null).length} open of ${z.spots.length}`}</p><div class="acts">${z.state === 'live' ? `<button data-act="strip:${w}">Strip</button><button data-act="fill:${w}">Add a boulder</button>` : `<button data-act="four:${w}">Take four</button><button data-act="one:${w}">Take one</button>`}<button data-act="zoom:${w}">Zoom in</button></div>`;
  }
  const c = document.createElement('div'); c.className = 'card g'; c.innerHTML = h; phone.appendChild(c);
  const cw = 250; c.style.left = Math.min(Math.max(8, x - r.left - cw / 2), r.width - cw - 8) + 'px'; const above = y - r.top - c.offsetHeight - 30; c.style.top = (above >= 60 ? above : Math.min(y - r.top + 30, r.height - c.offsetHeight - 8)) + 'px';
  navigator.vibrate?.(10);
}
phone.addEventListener('pointerdown', (e) => {
  if (e.target.closest('.card')) return; document.querySelector('.card')?.remove();
  const el = e.target.closest('svg [data-spot], svg [data-wall]'); if (!el || st.sheet) return;
  press = { el, x: e.clientX, y: e.clientY, held: false, drag: null };
  press.t = setTimeout(() => { if (!press) return; press.held = true; suppress = true;
    if (el.dataset.spot) { const { w, i, s } = spotAt(el); if (s.o === 0 && s.g != null) { st.lift = { w, i }; render(); press.el = document.querySelector(`[data-spot="${w}:${i}"]`); } }
    card(press.el, e.clientX, e.clientY); }, 450);
});
addEventListener('pointermove', (e) => {
  if (!press) return;
  const d = Math.hypot(e.clientX - press.x, e.clientY - press.y);
  if (!press.held) { if (d > 8) { clearTimeout(press.t); press = null; } return; } // a plain drag is the map's, not a boulder's
  if (!press.drag && d > 6 && st.lift) {
    document.querySelector('.card')?.remove(); const s = Z[st.lift.w].spots[st.lift.i];
    const g = document.createElement('div'); g.className = 'ghost'; g.textContent = GR[s.g]; g.style.background = C[s.c]; g.style.color = s.c === 'black' || s.c === 'purple' ? '#fff' : '#16141c'; document.body.appendChild(g); press.drag = g;
  }
  if (press.drag) {
    e.preventDefault(); press.drag.style.left = e.clientX + 'px'; press.drag.style.top = e.clientY + 'px';
    document.querySelectorAll('.drop').forEach((x) => x.classList.remove('drop'));
    document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-spot]')?.classList.add('drop');
  }
}, { passive: false });
addEventListener('pointerup', (e) => {
  if (!press) return; clearTimeout(press.t);
  if (press.drag) {
    press.drag.remove(); const tgt = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-spot]'), a = Z[st.lift.w].spots[st.lift.i];
    if (tgt) {
      const b = spotAt(tgt);
      if (b.s === a) {} else if (b.s.o === 0) { [a.g, b.s.g] = [b.s.g, a.g]; [a.c, b.s.c] = [b.s.c, a.c]; [a.done, b.s.done] = [b.s.done, a.done]; toast(a.g != null ? 'Swapped' : 'Moved'); }
      else if (b.s.o == null) { b.s.o = 0; Object.assign(b.s, { g: a.g, c: a.c, done: a.done }); Object.assign(a, { g: null, c: null, done: false }); toast('Moved. That spot is yours now'); }
      else toast(`That’s ${S[b.s.o][2]}’s`);
    }
    st.lift = null; st.sel = null; press = null; render(); return;
  }
  if (press.held && st.lift) { st.lift = null; render(); }
  press = null;
});
addEventListener('pointercancel', () => { if (press) { clearTimeout(press.t); press.drag?.remove(); press = null; st.lift = null; } });
phone.addEventListener('contextmenu', (e) => e.preventDefault());
// glass tips toward the finger
document.addEventListener('pointerdown', (e) => {
  const g = e.target.closest('.g'); if (!g || g.classList.contains('dock') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r = g.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5, base = g.classList.contains('hint') ? 'translateX(-50%) ' : '';
  g.classList.add('press'); g.style.transform = `${base}perspective(500px) rotateY(${x * 10}deg) rotateX(${-y * 8}deg) scale(.97)`;
  const up = () => { g.classList.remove('press'); g.style.transform = base; removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
});
addEventListener('hashchange', () => { const h = location.hash.slice(1); if (SCENES.some((s) => s[0] === h) && h !== scene) { setScene(h); render(); } });
setScene(scene);
new ResizeObserver(() => { cur = null; render(); }).observe(phone);
}
