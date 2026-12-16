{
// Spots sit evenly along the line through the zone's climbs, in wall order (snap to the wall).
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
for (const w of WALLS) { if (w.pins.length) { const top = w.pins.reduce((a, p) => (p[1] < a[1] ? p : a)); const xs = w.pins.map((p) => p[0]); w.la = [Math.min(...xs) - 4, top[1] - 16]; w.pb = [Math.min(...xs), Math.min(...w.pins.map((p) => p[1])), Math.max(...xs), Math.max(...w.pins.map((p) => p[1]))]; } else w.pb = w.bb; }
const W = WALLS, byId = Object.fromEntries(W.map((w) => [w.id, w])), byName = Object.fromEntries(W.map((w) => [w.name, w.id]));
const FAM = { t: '#5FB8A6', s: '#6FA6CC', p: '#E6E6EA' };
const C = { red: '#E5484D', orange: '#F07A1E', yellow: '#F6DC3C', pink: '#F27FB8', blue: '#3E8BF0', green: '#35C27A', purple: '#9B6BFF', black: '#1B1B1F', white: '#F2F2F3' };
const WARM = ['red', 'orange', 'yellow', 'pink'], COOL = ['blue', 'green', 'purple', 'black', 'white'];
const GR = Array.from({ length: 11 }, (_, i) => 'V' + i), CURVE = [6, 10, 13, 14, 13, 11, 9, 7, 5, 3, 2];
const S = [['You', '#D9CFB4'], ['JR', '#8FA7C9'], ['DK', '#C9A38F'], ['AL', '#9CC29A'], ['TS', '#C59BC2'], ['MP', '#C2BE8F'], ['CN', '#8FC2BD'], ['RB', '#B0A0D6'], ['EH', '#D6A0A8'], ['SW', '#A8B8A0'], ['KO', '#A0B4D6']];
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const DIRS = [
  ['a', 'Map', 'The map is the board. This is the version built on its branch today.', ['Tap a zone number (try 11) to zoom in, then Take four.', 'Tap one of your spots (cream ring), pick a grade and a colour.', 'Tap one of yours, then another of yours: they swap.', 'Put orange next to red to see the warm warning.'], 'Good: you see the whole room and who is where. Watch: spots on busy walls are small for a thumb.'],
  ['b', 'Strip', 'The map says where; a big strip under it is where you work.', ['Tap a zone’s name on the map to open its strip.', 'Tap Take four, then set your spots in the big tiles.', 'Tiles run left to right, the way the wall does.', 'The map above updates as you go.'], 'Good: thumb-size targets, wall order. Watch: two places to look.'],
  ['c', 'Rows', 'No big map. Every zone is a row, with a small locator showing where it is in the gym.', ['Scroll the zones; each row shows who is on it.', 'Tap a zone’s name to take four spots.', 'Set and swap in the row’s tiles.', 'The locator answers “where is zone 17?”.'], 'Good: closest to the whiteboard; all zones and all setters at a glance. Watch: less feel for the room.'],
  ['d', 'Pool', 'The day’s grade curve becomes a pool you take grades from. Colours are suggested from your neighbours.', ['Zoom into a zone and take four spots, as on the map.', 'Tap a grade in the pool, then one of your empty spots.', 'A colour is suggested: cool next to warm, never the same as a neighbour.', 'Tap a set boulder to change its colour, or tap two to swap.'], 'Good: the curve fills itself, fewer choices per boulder. Watch: suggestions may feel pushy.'],
];
let dir = (location.hash || '#a').slice(1); if (!DIRS.some((d) => d[0] === dir)) dir = 'a';
let stage = 'set', sel = null, arm = null, focus = null, msg = '';
const today = new Set(['Hummingbird 7', 'Hummingbird 8', 'Hummingbird 9', 'Hummingbird 10', 'Hummingbird 11', 'Comp Wall 15', 'Comp Wall 16'].map((n) => byName[n]));
const spots = Object.fromEntries(W.map((w) => [w.id, w.pins.map(() => ({ o: null, g: null, c: null }))]));
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pre = { 'Hummingbird 7': [1, 2, 3], 'Hummingbird 8': [4, 5], 'Hummingbird 9': [6, 7, 8], 'Hummingbird 10': [9], 'Comp Wall 15': [10, 1] };
for (const [n, who] of Object.entries(pre)) {
  const sp = spots[byName[n]];
  who.forEach((s, k) => { for (let i = k * 4; i < k * 4 + 4 && i < sp.length; i++) { sp[i].o = s; if (rnd() < 0.7) { sp[i].g = GR[Math.min(10, Math.floor(rnd() * 8))]; sp[i].c = (i % 2 ? COOL : WARM)[Math.floor(rnd() * 4)]; } } });
}
const hb7 = spots[byName['Hummingbird 7']]; Object.assign(hb7[5], { g: 'V4', c: 'orange' }); Object.assign(hb7[6], { g: 'V2', c: 'red' });
const warmPair = (w, i) => { const s = spots[w]; return WARM.includes(s[i].c) && ((s[i - 1] && WARM.includes(s[i - 1].c)) || (s[i + 1] && WARM.includes(s[i + 1].c))); };
const who = (w) => [...new Set(spots[w].map((s) => s.o).filter((o) => o != null))];
const mine = () => Object.entries(spots).flatMap(([w, a]) => a.map((s, i) => ({ w, i, s })).filter((x) => x.s.o === 0));
const total = () => [...today].reduce((n, w) => n + spots[w].length, 0);
const target = () => { const t = total(), sum = CURVE.reduce((a, b) => a + b); return CURVE.map((c) => Math.round((c / sum) * t)); };
const placed = () => GR.map((g) => [...today].reduce((n, w) => n + spots[w].filter((s) => s.g === g).length, 0));
function suggest(w, i) {
  const s = spots[w], nb = [s[i - 1]?.c, s[i + 1]?.c].filter(Boolean), used = mine().map((x) => x.s.c);
  const warmNext = nb.some((c) => WARM.includes(c));
  const pool = warmNext ? COOL.slice(0, 3) : used.filter((c) => WARM.includes(c)).length <= used.filter((c) => COOL.includes(c)).length ? WARM : COOL.slice(0, 3);
  return pool.find((c) => !nb.includes(c) && !used.includes(c)) ?? pool.find((c) => !nb.includes(c)) ?? pool[0];
}
// Actions
function take(w) {
  const open = spots[w].map((s, i) => (s.o == null ? i : -1)).filter((i) => i >= 0).slice(0, 4);
  if (!open.length) return (msg = 'No open spots left on this zone');
  open.forEach((i) => (spots[w][i].o = 0)); sel = null; focus = w;
  msg = '';
}
function tapSpot(w, i) {
  const s = spots[w][i];
  if (s.o == null) return (msg = 'Take four first, or hold the spot to take just this one');
  if (s.o !== 0) return (msg = `That’s ${S[s.o][0]}’s spot`);
  if (dir === 'd' && arm && !s.g) { s.g = arm; s.c = suggest(w, i); msg = `${arm}, ${s.c} suggested. Tap it to change the colour`; arm = null; sel = null; return; }
  if (sel && !(sel.w === w && sel.i === i) && spots[sel.w][sel.i].g) {
    const a = spots[sel.w][sel.i];
    [a.g, s.g] = [s.g, a.g]; [a.c, s.c] = [s.c, a.c]; sel = null; msg = 'Swapped places'; return;
  }
  sel = sel ? null : { w, i }; msg = '';
}
// Map drawing
const gymBB = W.reduce((b, w) => [Math.min(b[0], w.bb[0]), Math.min(b[1], w.bb[1]), Math.max(b[2], w.bb[2]), Math.max(b[3], w.bb[3])], [1e9, 1e9, -1e9, -1e9]);
let cur = null;
function frame(ids, pw, ph, bottom) {
  let b = ids.reduce((b, id) => { const w = byId[id], q = ids.length === 1 ? w.pb : w.bb; return [Math.min(b[0], q[0] - 14, w.la[0] - 10), Math.min(b[1], q[1] - 10, w.la[1] - 14), Math.max(b[2], q[2] + 14, w.la[0] + (ids.length === 1 ? 40 : 120)), Math.max(b[3], q[3] + 14)]; }, [1e9, 1e9, -1e9, -1e9]);
  const mw = ids.length === 1 ? 105 : 230; if (b[2] - b[0] < mw) { const c = (b[0] + b[2]) / 2; b[0] = c - mw / 2; b[2] = c + mw / 2; }
  const pad = 24; b = [b[0] - pad, b[1] - pad - 50 * ((b[3] - b[1]) / ph), b[2] + pad, b[3] + pad];
  let w = b[2] - b[0], h = b[3] - b[1];
  const avail = ph - bottom; // keep content above the dock
  if (w / pw > h / avail) h = (w / pw) * avail; else w = (h / avail) * pw;
  const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
  const H = (h * ph) / avail;
  return [cx - w / 2, cy - h / 2, w, H];
}
const num = (w) => (byId[w].name.match(/(\d+)$/) || [, byId[w].name[0]])[1];
const YOU = S[0][1];
function pins(ids, k) {
  // One numbered pin per zone, pushed apart so none overlap.
  const P = ids.map((id) => { const p = byId[id].pins, n = p.length; return { id, x: p.reduce((a, q) => a + q[0], 0) / n, y: p.reduce((a, q) => a + q[1], 0) / n - 10 * k }; });
  const R = 30 * k;
  for (let it = 0; it < 40; it++) for (const a of P) for (const b of P) { if (a === b) continue; const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01; if (d < R) { const m = (R - d) / 2; a.x -= (dx / d) * m; a.y -= (dy / d) * m; b.x += (dx / d) * m; b.y += (dy / d) * m; } }
  return P;
}
function mapSVG(o) {
  const k = Math.max(o.vb[2] / o.pw, o.vb[3] / o.ph);
  const walls = [...W].sort((a, b) => a.bb[3] - b.bb[3]);
  let s = `<svg class="map" id="map" viewBox="${(cur ?? o.vb).join(' ')}" preserveAspectRatio="xMidYMid meet" style="${o.style ?? ''}">`;
  for (const w of walls) {
    const lit = today.has(w.id), f = FAM[w.f], on = o.focus === w.id;
    const op = o.plan ? (lit ? 1 : 0.55) : on ? 1 : o.focus ? (lit ? 0.4 : 0.14) : lit ? 1 : 0.2;
    s += `<g opacity="${op}" ${o.plan ? `data-plan="${w.id}" style="cursor:pointer"` : lit && !on && o.marks ? `data-focus="${w.id}" style="cursor:pointer"` : ''}>`;
    for (const [d, sh] of w.faces) s += `<path d="${d}" fill="hsl(240 4% ${(on ? 24 : 17) + sh * 16}%)" stroke="#0e0e10" stroke-width="${0.6 * k}"/>`;
    s += `<path d="${w.cap}" fill="${o.plan && lit ? f + '40' : '#2b2b31'}" stroke="${on ? '#f2f2f3' : f}" stroke-width="${(on ? 2.6 : o.plan && lit ? 3 : 2) * k}" stroke-linejoin="round"/></g>`;
  }
  if (o.plan) {
    const done = new Set();
    for (const w of W) if (today.has(w.id) && !done.has(w.s)) { done.add(w.s); const ws = W.filter((x) => x.s === w.s && today.has(x.id)); const cx = ws.reduce((a, x) => a + (x.bb[0] + x.bb[2]) / 2, 0) / ws.length, cy = Math.min(...ws.map((x) => x.bb[1])); s += `<text x="${cx}" y="${cy - 10 * k}" text-anchor="middle" font-size="${13 * k}" fill="#f2f2f3" font-weight="600" style="paint-order:stroke" stroke="#121214" stroke-width="${4 * k}">${w.s}</text>`; }
  }
  if (o.marks) {
    if (o.focus) { const w = byId[o.focus]; w.pins.forEach(([x, y], i) => (s += chip(o.focus, i, x, y, k))); }
    for (const p of pins([...today].filter((id) => id !== o.focus), k)) {
      const n = num(p.id), r = 13 * k;
      s += `<g data-focus="${p.id}" style="cursor:pointer" opacity="${o.focus ? 0.7 : 1}"><circle cx="${p.x}" cy="${p.y}" r="${r + 8 * k}" fill="transparent"/><circle cx="${p.x}" cy="${p.y}" r="${r}" fill="rgb(28 28 33 / .92)" stroke="rgb(255 255 255 / .38)" stroke-width="${0.8 * k}"/><text x="${p.x}" y="${p.y + 4.3 * k}" text-anchor="middle" font-size="${12.5 * k}" font-weight="600" fill="#f2f2f3">${n}</text></g>`;
    }
  }
  return s + '</svg>';
}
function chip(w, i, x, y, k) {
  const sp = spots[w][i], isSel = sel && sel.w === w && sel.i === i, z = isSel ? 1.22 : 1;
  const set = !!sp.g, cw = (set ? 27 : 20) * k * z, ch = (set ? 18 : 13) * k * z, rx = (set ? 6 : 5) * k * z;
  let s = `<g data-spot="${w}:${i}" style="cursor:pointer"><rect x="${x - 17 * k}" y="${y - 15 * k}" width="${34 * k}" height="${30 * k}" fill="transparent"/>`;
  const ring = isSel ? '#f2f2f3' : sp.o === 0 ? YOU : '#121214', rw = (isSel || sp.o === 0 ? 2.2 : 1.6) * k;
  s += `<rect x="${x - cw / 2 - rw}" y="${y - ch / 2 - rw}" width="${cw + 2 * rw}" height="${ch + 2 * rw}" rx="${rx + rw}" fill="${ring}"/>`;
  if (set) {
    const dark = sp.c === 'black' || sp.c === 'purple';
    s += `<rect x="${x - cw / 2}" y="${y - ch / 2}" width="${cw}" height="${ch}" rx="${rx}" fill="${C[sp.c]}"/>${sp.c === 'black' ? `<rect x="${x - cw / 2 + 0.6 * k}" y="${y - ch / 2 + 0.6 * k}" width="${cw - 1.2 * k}" height="${ch - 1.2 * k}" rx="${rx}" fill="none" stroke="rgb(255 255 255 / .55)" stroke-width="${1.1 * k}"/>` : ''}<text x="${x}" y="${y + 4.2 * k * z}" text-anchor="middle" font-size="${11.5 * k * z}" font-weight="650" fill="${dark ? '#fff' : '#16141c'}">${sp.g}</text>`;
  } else s += `<rect x="${x - cw / 2}" y="${y - ch / 2}" width="${cw}" height="${ch}" rx="${rx}" fill="${sp.o == null ? '#26262c' : '#3a3a42'}"/>`;
  return s + '</g>';
}
function locator(id) {
  return `<svg viewBox="${gymBB[0] - 10} ${gymBB[1] - 10} ${gymBB[2] - gymBB[0] + 20} ${gymBB[3] - gymBB[1] + 20}" aria-hidden="true">${W.map((w) => `<path d="${w.cap}" fill="${w.id === id ? FAM[w.f] : '#4a4a52'}" stroke="${w.id === id ? FAM[w.f] : '#4a4a52'}" stroke-width="${w.id === id ? 22 : 8}" stroke-linejoin="round"/>`).join('')}</svg>`;
}
// Pieces
const ini = (w) => `<span class="ini">${who(w).map((o) => `<i style="background:${S[o][1]}">${S[o][0]}</i>`).join('')}</span>`;
function cell(w, i) {
  const s = spots[w][i], isSel = sel && sel.w === w && sel.i === i;
  const st = s.g ? `background:${C[s.c]};color:${s.c === 'black' || s.c === 'purple' ? '#fff' : '#16141c'};${s.c === 'black' ? '--in:inset 0 0 0 1px rgb(255 255 255/.55);' : ''}` : `background:${s.o == null ? '#222227' : '#33333a'}`;
  return `<button class="cell ${s.o === 0 ? 'mine' : ''} ${isSel ? 'sel' : ''}" style="${st}" data-spot="${w}:${i}" aria-label="Spot ${i + 1}${s.g ? ', ' + s.g + ' ' + s.c : s.o == null ? ', open' : ''}">${s.g ?? ''}</button>`;
}
function tray() {
  const s = spots[sel.w][sel.i];
  const sw = (c) => `<button class="sw ${c === 'black' ? 'blk' : ''} ${s.c === c ? 'on' : ''}" style="background:${C[c]}" data-c="${c}" aria-label="${c}"></button>`;
  const warn = s.g && warmPair(sel.w, sel.i) ? (() => { const a = spots[sel.w], n = [a[sel.i - 1], a[sel.i + 1]].find((x) => x && WARM.includes(x.c)); return `<span class="warn">${cap(s.c)} next to ${n.c}: both warm</span>`; })() : `<span>Tap another of yours to swap</span>`;
  return `<div class="dock g">${dir === 'd' ? '' : (() => { const t = target(), p = placed(); return `<div class="row gr">${GR.map((g, i) => `<button data-g="${g}" class="${s.g === g ? 'on' : ''} ${p[i] >= t[i] ? 'used' : ''}">${g}</button>`).join('')}</div>`; })()}
    <div class="row cr">${WARM.map(sw).join('')}<span style="width:6px"></span>${COOL.map(sw).join('')}</div>
    <div class="cap">${warn}<button data-give>Give back</button></div></div>`;
}
function curve(armable) {
  const t = target(), p = placed(), mx = Math.max(...t.map((v, i) => Math.max(v, p[i])), 1), H = 64;
  return `<div class="curve" role="group" aria-label="Grade curve: set against needed">${GR.map((g, i) => {
    const need = Math.max(0, t[i] - p[i]), over = Math.max(0, p[i] - t[i]), th = Math.max(3, (t[i] / mx) * H), fh = (Math.min(p[i], t[i]) / mx) * H, oh = (over / mx) * H;
    const top = over ? `+${over}` : need ? need : '';
    const tag = armable ? `button data-arm="${g}"` : 'div';
    return `<${tag} class="col ${arm === g ? 'on' : ''} ${over ? 'over' : ''}" aria-label="${g}: ${p[i]} set of ${t[i]}${need ? `, ${need} to go` : over ? `, ${over} over` : ', done'}"><span class="num">${top}</span><span class="stack" style="height:${H}px">${oh ? `<span class="ov" style="height:${oh}px"></span>` : ''}<span class="trk" style="height:${th}px"><span class="fil" style="height:${fh}px"></span></span></span><span class="gx">${g}</span><span class="tip">${g} · ${p[i]} set of ${t[i]}</span></${armable ? 'button' : 'div'}>`;
  }).join('')}</div><div class="key"><span><i class="k1"></i>Set</span><span><i class="k2"></i>Still needed (number above)</span>${p.some((v, i) => v > t[i]) ? '<span><i class="k3"></i>Over plan</span>' : ''}</div>`;
}
const sums = () => { const t = target(), p = placed(); const set = p.reduce((a, v, i) => a + Math.min(v, t[i]), 0), all = t.reduce((a, b) => a + b, 0); return { set: p.reduce((a, b) => a + b, 0), left: all - set, all }; };
function poolDock() {
  const m = sums();
  return `<div class="dock g"><div class="hero"><b>${m.set}</b><span>of ${m.all} set</span><em>${arm ? `Tap one of your spots for ${arm}` : 'Pick a grade'}</em></div>${curve(true)}</div>`;
}
function zoneDock(w) {
  const mineHere = spots[w].filter((s) => s.o === 0), open = spots[w].filter((s) => s.o == null).length;
  const warm = spots[w].map((_, i) => i).filter((i) => spots[w][i].g && warmPair(w, i));
  const warmLine = warm.length ? `<p class="note"><span class="dotw"></span>${cap(spots[w][warm[0]].c)} and ${spots[w][warm[1]]?.c ?? 'a warm colour'} side by side at ${warm[0] + 1}–${warm[0] + 2}</p>` : '';
  return `<div class="dock g"><div class="zt"><div><h3>${byId[w].name}</h3><p>${open} open of ${spots[w].length}${mineHere.length ? ` · yours ${mineHere.filter((s) => s.g).length}/${mineHere.length} set` : ''}</p></div>${ini(w)}</div>${warmLine}
    ${mineHere.length ? `<p class="small">Tap one of yours to set it. Hold any boulder for more, or drag yours to move it.</p>` : open ? `<button class="cta" data-take="${w}">Take four</button>` : '<p class="small">No open spots here.</p>'}</div>`;
}
const dock = () => {
  if (stage === 'plan') return '';
  if (sel) return tray();
  const fz = focus && today.has(focus) ? focus : null;
  if (dir === 'd' && fz) return poolDock();
  if (dir === 'a' && fz) return zoneDock(fz);
  if (msg) return `<div class="hint g">${msg}</div>`;
  return dir === 'c' ? '' : dir === 'b' ? '' : `<div class="hint g">Tap a zone to open it</div>`;
};
function planView(pw, ph) {
  const m = sums();
  return mapSVG({ vb: frame(W.map((w) => w.id), pw, ph, 280), pw, ph, plan: true }) +
    `<div class="hdr"><span class="pill g">Plan the day</span></div>
    <div class="dock g"><div class="hero"><b>${m.all}</b><span>climbs on ${today.size} zones</span><em>Tap walls to add or remove</em></div>
    ${curve(false)}<button class="cta" data-stage="set">Open the day</button></div>`;
}
function setView(pw, ph) {
  const fz = focus && today.has(focus) ? focus : null;
  const back = fz && dir !== 'c' ? '<button class="pill g" data-focus="">‹ Today</button>' : '<button class="pill g" data-stage="plan">‹ Plan</button>';
  const hdr = `<div class="hdr">${back}</div>`;
  if (dir === 'a' || dir === 'd') return mapSVG({ vb: frame(fz ? [fz] : [...today], pw, ph, sel ? 200 : fz ? (dir === 'd' ? 190 : 170) : 70), pw, ph, marks: true, focus: fz }) + hdr + dock();
  if (dir === 'b') {
    const mh = ph * 0.44;
    const mineHere = fz ? spots[fz].filter((s) => s.o === 0).length : 0;
    const strip = fz ? `<div class="zt"><div><h3>${byId[fz].name}</h3><p>${spots[fz].filter((s) => s.o == null).length} open of ${spots[fz].length} · left to right</p></div>${ini(fz)}</div><div class="cells">${spots[fz].map((_, i) => cell(fz, i)).join('')}</div>${mineHere ? '' : `<button class="cta" data-take="${fz}">Take four</button>`}`
      : `${[...today].map((w) => `<button class="zh" data-focus="${w}"><span class="zn">${num(w)}</span><span class="nm">${byId[w].name}<small>${spots[w].filter((s) => s.o == null).length} open of ${spots[w].length}</small></span>${ini(w)}</button>`).join('')}`;
    return mapSVG({ vb: frame(fz ? [fz] : [...today], pw, mh, 0), pw, ph: mh, marks: true, style: `height:${mh}px;bottom:auto`, focus: fz }) + hdr + `<div class="sheet">${strip}</div>` + dock();
  }
  return hdr + `<div class="list">${[...today].map((w) => { const mineHere = spots[w].some((s) => s.o === 0); return `<div class="zr ${focus === w ? 'on' : ''}"><div class="zh">${locator(w)}<span class="nm">${byId[w].name}<small>${spots[w].filter((s) => s.o == null).length} open of ${spots[w].length}</small></span>${ini(w)}</div><div class="cells">${spots[w].map((_, i) => cell(w, i)).join('')}</div>${mineHere ? '' : `<button class="take" data-take="${w}">Take four</button>`}</div>`; }).join('')}</div>` + dock();
}
// Render
const phone = document.getElementById('phone'), notes = document.getElementById('notes'), seg = document.getElementById('dir');
function render() {
  const pw = phone.clientWidth, ph = phone.clientHeight;
  seg.innerHTML = DIRS.map(([id, n]) => `<button data-dir="${id}" aria-pressed="${id === dir}">${n}</button>`).join('');
  const d = DIRS.find((x) => x[0] === dir);
  notes.innerHTML = `<h2>${d[1]}</h2><p>${d[2]}</p><ol>${d[3].map((t) => `<li>${t}</li>`).join('')}</ol><p class="k">${d[4]}</p>
    <h2 style="margin-top:24px">Every gesture answers</h2><p>Tap a spot to set it. Press and hold anything (a spot, a boulder, a zone’s name) to see what it is and what you can do. Drag one of your boulders onto another spot to move it or swap; on the map it drags straight away, in tiles after a short hold so the list still scrolls. Dropping on someone else’s spot tells you whose it is.</p><h2 style="margin-top:24px">Same in all four</h2><p>Plan the day: tap ‹ Plan, tap walls to add or remove them; the grade curve fills from the number of climbs. Other setters (initials, each with their own muted colour) already hold some spots. A warm colour next to another warm one is noted in the zone’s sheet; nothing is blocked. Give back returns a spot.</p><p class="k">Sample crew and grades. Walls and climb positions are Silver Street’s.</p>`;
  phone.innerHTML = stage === 'plan' ? planView(pw, ph) : setView(pw, ph);
  glide();
}
function glide() {
  const svg = document.getElementById('map'); if (!svg) return;
  const pw = svg.clientWidth, ph = svg.clientHeight;
  const fz = focus && today.has(focus) ? focus : null;
  const tgt = stage === 'plan' ? frame(W.map((w) => w.id), pw, ph, 250) : dir === 'b' ? frame(fz ? [fz] : [...today], pw, ph, 0) : frame(fz ? [fz] : [...today], pw, ph, sel || dir === 'd' ? 190 : 70);
  const from = cur ?? tgt; cur = tgt;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || from.every((v, i) => Math.abs(v - tgt[i]) < 0.5)) return svg.setAttribute('viewBox', tgt.join(' '));
  const t0 = performance.now(), D = 520, ease = (t) => 1 - (1 - t) ** 3;
  const step = (now) => { const t = Math.min(1, (now - t0) / D), e = ease(t); svg.setAttribute('viewBox', from.map((v, i) => v + (tgt[i] - v) * e).join(' ')); if (t < 1 && svg.isConnected) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
document.addEventListener('click', (e) => {
  if (suppress && !e.target.closest('[data-act]')) { suppress = false; return; } suppress = false;
  const act = e.target.closest('[data-act]');
  if (act) { const [k, w, i] = act.dataset.act.split(':'); document.querySelector('.card')?.remove();
    if (k === 'four') take(w); else if (k === 'one') { const j = i != null ? +i : spots[w].findIndex((q) => q.o == null); if (j >= 0) { spots[w][j].o = 0; focus = w; sel = { w, i: j }; msg = ''; } }
    else if (k === 'edit') { sel = { w, i: +i }; focus = w; } else if (k === 'give') { Object.assign(spots[w][+i], { o: null, g: null, c: null }); msg = 'Given back'; }
    else if (k === 'zoom') { focus = w; msg = ''; } else if (k === 'ask') msg = `Sent ${S[+w][0]} a swap request`;
    render(); return; }
  const el = e.target.closest('[data-dir],[data-stage],[data-take],[data-spot],[data-g],[data-c],[data-give],[data-plan],[data-arm],[data-focus]');
  if (!el) { if (e.target.closest('#phone') && (sel || arm)) { sel = null; arm = null; render(); } return; }
  const ds = el.dataset;
  if (ds.dir) { dir = ds.dir; sel = null; arm = null; msg = ''; history.replaceState(null, '', '#' + dir); cur = null; }
  else if (ds.stage) { stage = ds.stage; sel = null; msg = ''; }
  else if (ds.plan) { today.has(ds.plan) ? today.delete(ds.plan) : today.add(ds.plan); }
  else if (ds.take) take(ds.take);
  else if (ds.focus !== undefined) { focus = ds.focus || null; sel = null; msg = ''; }
  else if (ds.spot) { const [w, i] = ds.spot.split(':'); tapSpot(w, +i); }
  else if (ds.g && sel) { const s = spots[sel.w][sel.i]; s.g = ds.g; if (!s.c) s.c = suggest(sel.w, sel.i); }
  else if (ds.c && sel) { const s = spots[sel.w][sel.i]; s.c = ds.c; if (!s.g) s.g = 'V3'; const wp = warmPair(sel.w, sel.i); msg = wp ? 'Two warm colours side by side' : 'Set. Tap another spot, or two of yours to swap'; sel = null; }
  else if (ds.give !== undefined && sel) { Object.assign(spots[sel.w][sel.i], { o: null, g: null, c: null }); sel = null; msg = 'Given back'; }
  else if (ds.arm) { arm = arm === ds.arm ? null : ds.arm; sel = null; }
  render();
});
// Hold for info; drag to move or swap. Tap still works as before.
let press = null, suppress = false;
const spotOf = (el) => { const [w, i] = el.dataset.spot.split(':'); return { w, i: +i, s: spots[w][+i] }; };
function card(el, x, y) {
  const r = phone.getBoundingClientRect(); let h = '';
  if (el.dataset.spot) {
    const { w, i, s } = spotOf(el), z = byId[w], nb = [spots[w][i - 1], spots[w][i + 1]].filter((q) => q && q.c);
    h = `<b>${s.g ? `${s.g} · ${cap(s.c)}` : 'Empty spot'}</b><p>${z.name} · ${i + 1} of ${spots[w].length}, left to right</p><p>${s.o == null ? 'Nobody has it yet' : s.o === 0 ? 'Yours' : `${S[s.o][0]}’s`}${nb.length ? ` · next to ${nb.map((q) => q.c).join(' and ')}` : ''}</p>${s.g && warmPair(w, i) ? '<p class="warn">Two warm colours side by side</p>' : ''}
      <div class="acts">${s.o == null ? `<button data-act="one:${w}:${i}">Take this one</button><button data-act="four:${w}">Take four</button>` : s.o === 0 ? `<button data-act="edit:${w}:${i}">Grade and colour</button><button data-act="give:${w}:${i}">Give back</button>` : `<button data-act="ask:${s.o}">Ask ${S[s.o][0]} to swap</button>`}</div><p class="k">Or drag it onto another spot</p>`;
  } else {
    const w = el.dataset.take || el.dataset.focus; if (!w) return; const z = byId[w];
    h = `<b>${z.name}</b><p>${spots[w].filter((q) => q.o == null).length} open of ${spots[w].length} · ${who(w).map((o) => S[o][0]).join(', ') || 'nobody yet'}</p><div class="acts"><button data-act="four:${w}">Take four</button><button data-act="one:${w}">Take one</button><button data-act="zoom:${w}">Zoom in</button></div>`;
  }
  const c = document.createElement('div'); c.className = 'card g'; c.innerHTML = h; phone.appendChild(c);
  const cw = 250; c.style.left = Math.min(Math.max(8, x - r.left - cw / 2), r.width - cw - 8) + 'px'; const above = y - r.top - c.offsetHeight - 28; c.style.top = (above >= 60 ? above : Math.min(y - r.top + 28, r.height - c.offsetHeight - 8)) + 'px';
  navigator.vibrate?.(10);
}
phone.addEventListener('pointerdown', (e) => {
  if (e.target.closest('.card')) return;
  document.querySelector('.card')?.remove();
  const el = e.target.closest('[data-spot],[data-take],[data-focus]'); if (!el || stage === 'plan' || !el.closest('#phone')) return;
  press = { el, x: e.clientX, y: e.clientY, held: false, drag: null };
  press.t = setTimeout(() => { if (!press) return; press.held = true; suppress = true; card(el, e.clientX, e.clientY); }, 450);
});
addEventListener('pointermove', (e) => {
  if (!press) return;
  const d = Math.hypot(e.clientX - press.x, e.clientY - press.y);
  const quick = press.el.closest('svg') || press.held; // on the map a drag starts at once; in tiles after a hold, so lists still scroll
  if (!press.drag && d > 8) {
    clearTimeout(press.t);
    if (press.el.dataset.spot && quick && spotOf(press.el).s.o === 0 && spotOf(press.el).s.g) {
      document.querySelector('.card')?.remove(); const { s } = spotOf(press.el);
      const g = document.createElement('div'); g.className = 'ghost'; g.textContent = s.g; g.style.background = C[s.c]; g.style.color = s.c === 'black' || s.c === 'purple' ? '#fff' : '#16141c'; document.body.appendChild(g); press.drag = g; suppress = true;
    } else if (!press.held) { press = null; return; }
  }
  if (press?.drag) {
    e.preventDefault(); press.drag.style.left = e.clientX + 'px'; press.drag.style.top = e.clientY + 'px';
    document.querySelectorAll('.drop').forEach((x) => x.classList.remove('drop'));
    document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-spot]')?.classList.add('drop');
  }
}, { passive: false });
addEventListener('pointerup', (e) => {
  if (!press) return; clearTimeout(press.t);
  if (press.drag) {
    press.drag.remove(); const tgt = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-spot]'); const a = spotOf(press.el);
    if (tgt && tgt !== press.el) {
      const b = spotOf(tgt);
      if (b.s.o === 0) { [a.s.g, b.s.g] = [b.s.g, a.s.g]; [a.s.c, b.s.c] = [b.s.c, a.s.c]; msg = b.s.g && a.s.g ? 'Swapped' : 'Moved'; }
      else if (b.s.o == null) { b.s.o = 0; b.s.g = a.s.g; b.s.c = a.s.c; a.s.g = a.s.c = null; msg = 'Moved to an open spot, which is now yours'; }
      else msg = `That’s ${S[b.s.o][0]}’s spot. Hold it to ask them to swap`;
    } else msg = 'Drop it on another spot';
    sel = null; press = null; render(); return;
  }
  press = null;
});
addEventListener('pointercancel', () => { if (press) { clearTimeout(press.t); press.drag?.remove(); press = null; } });
phone.addEventListener('contextmenu', (e) => e.preventDefault());
// Glass tips toward the finger.
document.addEventListener('pointerdown', (e) => {
  const g = e.target.closest('.g'); if (!g || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r = g.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
  const base = getComputedStyle(g).transform === 'none' || g.classList.contains('hint') ? '' : '';
  g.classList.add('press'); g.style.transform = `${g.classList.contains('hint') ? 'translateX(-50%) ' : ''}perspective(500px) rotateY(${x * 10}deg) rotateX(${-y * 8}deg) scale(.97)`;
  const up = () => { g.classList.remove('press'); g.style.transform = g.classList.contains('hint') ? 'translateX(-50%)' : ''; removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
});
addEventListener('hashchange', () => { const h = location.hash.slice(1); if (DIRS.some((d) => d[0] === h) && h !== dir) { dir = h; cur = null; render(); } });
const ro = new ResizeObserver(() => { cur = null; render(); }); ro.observe(phone);
}
