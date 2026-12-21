// MOCK (owner 2026-12-20): a belt of see-through grade cards over the map. It turns under the finger, runs on when it is
// thrown and settles on a card; a tap on a side card brings it to the middle, a tap on the middle one opens it. Round an
// island it never ends. Positions are written straight to the cards each frame; React only hears about the card passed.
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPE } from 'react';
import { haptics } from '../../design/haptics';
import { holdLook } from '../../map/holdLook';

export type BeltCard = { id: string; grade: string; hex: string; zone: string };
type Props = { cards: BeltCard[]; loop: boolean; at: string; wide: boolean; onAt: (id: string, settled: boolean) => void; onOpen: (id: string) => void };

const mod = (k: number, n: number) => ((k % n) + n) % n;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const CARD_W = 116;
const CARD_H = 132;
/** Moving faster than this (cards a second) the grades start to smear. */
const SMEAR_FROM = 5;
const TELL_MS = 90;

export function Belt({ cards, loop, at, wide, onAt, onOpen }: Props) {
  const n = cards.length;
  const step = wide ? 11 : 21; // degrees of the drum between two cards
  const R = 124 / Math.sin((step * Math.PI) / 180);
  const side = Math.min(wide ? 7 : 4, loop ? Math.floor((n - 1) / 2) : 99);
  const root = useRef<HTMLDivElement>(null);
  const els = useRef(new Map<number, HTMLElement>());
  const start = Math.max(0, cards.findIndex((c) => c.id === at));
  const [mid, setMid] = useState(start);
  const s = useRef({ pos: start, vel: 0, to: start, w: 11, run: false, raf: 0, down: null as null | { x: number; pos: number; pid: number; moved: boolean; k: number | null; trail: [number, number][] }, mid: start, told: at, toldAt: 0 });
  const cb = useRef({ onAt, onOpen, cards });
  cb.current = { onAt, onOpen, cards };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const draw = () => {
    const q = s.current;
    const fast = still ? 0 : clamp((Math.abs(q.vel) - SMEAR_FROM) / 22, 0, 1);
    const dir = Math.sign(q.vel);
    for (const [k, el] of els.current) {
      const d = k - q.pos;
      const a = (d * step * Math.PI) / 180;
      const near = Math.max(0, 1 - Math.abs(d));
      const x = R * Math.sin(a);
      const z = R * (Math.cos(a) - 1) * (wide ? 0.8 : 1);
      el.style.transform = `perspective(900px) translate3d(${x.toFixed(2)}px, ${(-10 * near).toFixed(2)}px, ${z.toFixed(2)}px) rotateY(${(d * step * 0.75).toFixed(2)}deg) scale(${(0.9 + 0.12 * near + 0.05 * fast).toFixed(4)}, ${(0.9 + 0.12 * near - 0.03 * fast).toFixed(4)})`;
      el.style.opacity = String(clamp((side + 0.4 - Math.abs(d)) / 1.4, 0, 1));
      el.style.zIndex = String(50 - Math.round(Math.abs(d) * 4));
      el.style.setProperty('--near', near.toFixed(3));
      const face = el.querySelector<HTMLElement>('[data-face]');
      if (face) {
        // Thrown, the grade leaves a trail behind it, as a wheel's numbers do.
        face.style.textShadow = fast > 0.02 ? [1, 2, 3, 4, 5].map((i) => `${(dir * i * 7 * fast).toFixed(1)}px 0 ${(1 + i * 1.2 * fast).toFixed(1)}px rgb(242 242 243 / ${(0.42 * (1 - i / 6.5) * Math.min(1, fast * 2)).toFixed(3)})`).join(',') : '';
        face.style.opacity = String(1 - 0.35 * fast);
      }
    }
  };
  /** The card in the middle: a tick as each one passes, and the map told now and then, and always at the end. */
  const pass = (end: boolean) => {
    const q = s.current;
    const k = Math.round(q.pos);
    if (k !== q.mid) {
      q.mid = k;
      setMid(k);
      haptics.selectionChanged();
    }
    const id = cb.current.cards[mod(k, n)]?.id;
    const now = performance.now();
    if (id && (end || (id !== q.told && now - q.toldAt > TELL_MS))) {
      q.told = id;
      q.toldAt = now;
      cb.current.onAt(id, end);
    }
  };
  const go = () => {
    const q = s.current;
    if (q.run) return;
    q.run = true;
    let prev = performance.now();
    const tick = (now: number) => {
      const dt = clamp((now - prev) / 1000, 0.001, 0.034);
      prev = now;
      if (q.down?.moved) q.vel *= Math.exp(-dt * 6); // held still, the smear dies away
      else
        for (let i = 0; i < 4; i++) {
          q.vel += (q.w * q.w * (q.to - q.pos) - 2 * q.w * q.vel) * (dt / 4);
          q.pos += q.vel * (dt / 4);
          if (Math.abs(q.to - q.pos) < 1.5) q.w = Math.min(11, q.w + dt * 5);
        }
      const done = !q.down?.moved && Math.abs(q.to - q.pos) < 0.002 && Math.abs(q.vel) < 0.03;
      if (done) [q.pos, q.vel] = [q.to, 0];
      pass(done);
      draw();
      if (done) q.run = false;
      else q.raf = requestAnimationFrame(tick);
    };
    q.raf = requestAnimationFrame(tick);
  };
  const to = (k: number, w = 11) => {
    const q = s.current;
    q.to = loop ? k : clamp(k, 0, n - 1);
    q.w = w;
    if (still) [q.pos, q.vel] = [q.to, 0];
    go();
  };
  useLayoutEffect(draw);
  useEffect(() => () => cancelAnimationFrame(s.current.raf), []);
  // A climb tapped on the map: round to it, the short way.
  useEffect(() => {
    const q = s.current;
    if (q.told === at || q.down) return;
    const i = cards.findIndex((c) => c.id === at);
    if (i < 0) return;
    q.told = at;
    const here = Math.round(q.pos);
    let d = i - mod(here, n);
    if (loop && Math.abs(d) > n / 2) d -= Math.sign(d) * n;
    to(here + d, 8);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);

  const down = (e: RPE) => {
    const q = s.current;
    if (q.down || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const hit = (e.target as HTMLElement).closest<HTMLElement>('[data-belt-card]');
    // A finger on a turning belt stops it: that press picks nothing.
    const turning = Math.abs(q.vel) > 1.5;
    q.down = { x: e.clientX, pos: q.pos, pid: e.pointerId, moved: turning, k: hit && !turning ? Number(hit.dataset.beltCard) : null, trail: [[performance.now(), e.clientX]] };
    root.current!.setPointerCapture(e.pointerId);
  };
  const move = (e: RPE) => {
    const q = s.current;
    const g = q.down;
    if (!g || e.pointerId !== g.pid) return;
    const dx = e.clientX - g.x;
    if (!g.moved && Math.abs(dx) < 6) return;
    if (!g.moved) [g.moved, g.x, g.pos] = [true, e.clientX, q.pos];
    const now = performance.now();
    g.trail = [...g.trail.filter(([t]) => now - t < 90), [now, e.clientX]];
    let p = g.pos - (e.clientX - g.x) / 118;
    if (!loop && (p < 0 || p > n - 1)) { const edge = p < 0 ? 0 : n - 1; p = edge + (p - edge) * 0.35; }
    const [t0, x0] = g.trail[0]!;
    if (now - t0 > 12) q.vel = -(e.clientX - x0) / 118 / ((now - t0) / 1000);
    q.pos = p;
    go();
  };
  const up = (e: RPE) => {
    const q = s.current;
    const g = q.down;
    if (!g || e.pointerId !== g.pid) return;
    q.down = null;
    if (!g.moved) {
      if (g.k === null || e.type === 'pointercancel') return;
      if (g.k === Math.round(q.pos)) return cb.current.onOpen(cb.current.cards[mod(g.k, n)]!.id);
      return to(g.k, 9);
    }
    const now = performance.now();
    const [t0, x0] = g.trail.find(([t]) => now - t < 90) ?? [now, e.clientX];
    const v = now - t0 > 12 ? clamp(-(e.clientX - x0) / 118 / ((now - t0) / 1000), -45, 45) : 0;
    q.vel = v;
    // A flick is one card at least; a throw runs on.
    const reach = Math.abs(v) < 9 ? 0 : v * 0.36; // an ordinary swipe is one card; only a throw runs on
    let k = Math.round(q.pos + reach);
    if (Math.abs(v) > 1.2 && k === Math.round(g.pos)) k += Math.sign(v);
    if (!loop) k = clamp(k, 0, n - 1);
    const d = Math.abs(k - q.pos);
    to(k, Math.abs(v) > 3 && d > 0.6 ? clamp(Math.abs(v) / d, 3, 11) : 11);
  };

  const ks = Array.from({ length: side * 2 + 1 }, (_, i) => mid - side + i).filter((k) => loop || (k >= 0 && k < n));
  return (
    <div
      ref={root}
      data-belt
      data-glass-layer
      role="listbox"
      aria-label="Climbs, left to right"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'ArrowRight') to(Math.round(s.current.to) + 1); if (e.key === 'ArrowLeft') to(Math.round(s.current.to) - 1); if (e.key === 'Enter') onOpen(cards[mod(Math.round(s.current.pos), n)]!.id); }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onWheel={(e) => { const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; if (Math.abs(d) < 4 || performance.now() - s.current.toldAt < 60) return; to(Math.round(s.current.to) + Math.sign(d)); }}
      className="relative w-full cursor-grab touch-none outline-none select-none active:cursor-grabbing"
      style={{ height: CARD_H + 22 }}
    >
      {ks.map((k) => {
        const c = cards[mod(k, n)]!;
        return (
          <div
            key={k}
            ref={(el) => { if (el) els.current.set(k, el); else els.current.delete(k); }}
            data-belt-card={k}
            data-id={c.id}
            role="option"
            aria-selected={k === mid}
            aria-label={`${c.grade}, ${c.zone}`}
            className="belt-card absolute flex flex-col overflow-hidden px-[10px] pt-[11px]"
            style={{ width: CARD_W, height: CARD_H, left: `calc(50% - ${CARD_W / 2}px)`, bottom: 4, borderRadius: 22 }}
          >
            <span className="truncate text-[11.5px] leading-tight font-medium tracking-[-0.1px] text-white/80">{c.zone}</span>
            <span data-face className={`mt-auto pb-[13px] leading-none font-semibold tracking-[-1.5px] tabular-nums ${c.grade.length > 3 ? 'text-[34px]' : 'text-[46px]'}`}>{c.grade}</span>
            <span aria-hidden className="absolute inset-x-0 bottom-0 h-[8px]" style={{ background: holdLook(c.hex).background, boxShadow: `inset 0 1px 0 ${holdLook(c.hex).edge}` }} />
          </div>
        );
      })}
    </div>
  );
}
