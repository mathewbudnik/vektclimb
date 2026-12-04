// VEKT V-Wing Rank Evolution (Bronze -> Alphane):
// Shared split-V silhouette escalating outward by rank with sharp 135° lit/shadow plane splits
// and an optional 60fps Canvas energy/lightning layer for hero surfaces (WeekResult, Board, Profile).
import { divisionMeta } from '@vekt/shared';
import { useReducedMotion } from 'motion/react';
import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from 'react';

type Palette = { hi: string; mid: string; sh: string; dark: string; glow: string };

const RANK_PALETTE: readonly Palette[] = [
  { hi: '#E59D67', mid: '#AE6833', sh: '#6B3B16', dark: '#3E1F09', glow: '#B87333' }, // 0 Bronze
  { hi: '#D7E0E8', mid: '#929EA8', sh: '#4E5863', dark: '#2F363D', glow: '#B8C2CC' }, // 1 Silver
  { hi: '#FFE88A', mid: '#E3A419', sh: '#935F00', dark: '#523200', glow: '#F5C442' }, // 2 Gold
  { hi: '#D9EEF5', mid: '#7BB6C7', sh: '#3B6F80', dark: '#183C47', glow: '#9BE0F0' }, // 3 Platinum
  { hi: '#C7F8FF', mid: '#2BBCE0', sh: '#0E7CA1', dark: '#064059', glow: '#66E8FF' }, // 4 Diamond
  { hi: '#FF9CD0', mid: '#E82C8A', sh: '#6B113F', dark: '#240818', glow: '#E82C8A' }, // 5 Spectre (Magenta)
  { hi: '#FBE082', mid: '#00C875', sh: '#095938', dark: '#042618', glow: '#00E088' }, // 6 Jade
  { hi: '#FFC778', mid: '#FF4E2A', sh: '#871022', dark: '#2B040D', glow: '#FF542E' }, // 7 Terranova
  { hi: '#00E5FF', mid: '#FF2BD6', sh: '#FFC700', dark: '#2A0769', glow: '#FF2BD6' }, // 8 Alphane (prismatic: cyan, magenta, gold)
];

type Props = {
  floor: number;
  size?: number;
  animated?: boolean;
  locked?: boolean;
  /** Mount the 60fps Canvas energy/lightning layer behind hero emblems (HTML stage only, never inside Planes SVG). */
  canvasFx?: boolean;
  className?: string;
};

/** Draw one smooth flowing plasma-globe tendril from center `(cx, cy)` to an orbiting shell point. */
function drawPlasmaTendril(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  angle: number,
  radius: number,
  phase: number,
  time: number,
  color: string,
  lw: number,
) {
  const steps = 18;
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let s = 0; s <= steps; s += 1) {
    const f = s / steps;
    const bend =
      Math.sin(f * Math.PI * 2.2 - time * 1.1 + phase) * 9 * Math.sin(f * Math.PI) +
      Math.sin(f * Math.PI * 4.5 + time * 0.7 + phase * 1.7) * 3.5 * Math.sin(f * Math.PI);
    const radial = f * radius;
    const x = cx + Math.cos(angle) * radial - Math.sin(angle) * bend;
    const y = cy + Math.sin(angle) * radial + Math.cos(angle) * bend;
    if (s === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Gentle plasma node where the tendril meets the orbiting globe boundary
  const tipX = cx + Math.cos(angle) * radius;
  const tipY = cy + Math.sin(angle) * radius;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(tipX, tipY, lw * 1.35, 0, Math.PI * 2);
  ctx.fill();
}

function CrestCanvas({ floor, active }: { floor: number; active: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !active || floor < 4) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pal = RANK_PALETTE[Math.max(0, Math.min(RANK_PALETTE.length - 1, floor))]!;
    const w = canvas.width;
    const h = canvas.height;
    const cx = w * 0.5;
    const cy = h * 0.48;
    const motes = Array.from({ length: 14 }, () => ({
      x: cx + (Math.random() - 0.5) * w * 0.64,
      y: h * 0.78 + Math.random() * (h * 0.18),
      vy: -(0.3 + Math.random() * 0.55),
      vx: (Math.random() - 0.5) * 0.25,
      r: 1.1 + Math.random() * 1.6,
      life: Math.random(),
    }));

    let raf = 0;
    let time = 0;
    const tick = () => {
      time += 0.016;
      ctx.clearRect(0, 0, w, h);

      // Slow horizon flare sweep on Spectre+ (floor >= 5)
      if (floor >= 5) {
        const pulse = 0.42 + 0.18 * Math.sin(time * 1.4);
        const lg = ctx.createLinearGradient(8, 0, w - 8, 0);
        lg.addColorStop(0, 'transparent');
        lg.addColorStop(0.5, pal.hi);
        lg.addColorStop(1, 'transparent');
        ctx.globalAlpha = pulse * (floor >= 7 ? 0.72 : 0.4);
        ctx.fillStyle = lg;
        ctx.fillRect(8, cy, w - 16, 1.8);
        ctx.globalAlpha = 1;
      }

      // Smooth rising energy sparks on Diamond+
      for (const m of motes) {
        m.x += m.vx;
        m.y += m.vy;
        m.life += 0.01;
        if (m.life > 1 || m.y < h * 0.08) {
          m.x = cx + (Math.random() - 0.5) * w * 0.62;
          m.y = h * 0.76 + Math.random() * (h * 0.18);
          m.life = 0;
        }
        ctx.globalAlpha = Math.max(0, Math.sin(m.life * Math.PI) * (floor >= 7 ? 0.75 : 0.45));
        ctx.fillStyle = floor === 8 && m.r > 2 ? '#FFC700' : pal.hi;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Alphane: slow plasma tendrils sweeping around the crown, with no ring drawn around them (owner, 2026-11-29)
      if (floor === 8) {
        const globeR = Math.min(w, h) * 0.44;

        // 4 continuous sinuous plasma tendrils rotating gracefully inside the globe
        for (let t = 0; t < 4; t += 1) {
          const baseAngle = time * 0.34 + (t * Math.PI) / 2 + Math.sin(time * 0.55 + t) * 0.25;
          const isCyan = t % 2 === 0;
          ctx.globalAlpha = isCyan ? 0.75 : 0.68;
          drawPlasmaTendril(ctx, cx, cy, baseAngle, globeR, t * 1.9, time, isCyan ? '#00E5FF' : '#FFC700', isCyan ? 1.8 : 2.1);
        }
        ctx.globalAlpha = 1;
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [floor, active]);

  return (
    <canvas
      ref={ref}
      width={220}
      height={190}
      aria-hidden="true"
      className="pointer-events-none absolute -inset-2 h-[calc(100%+16px)] w-[calc(100%+16px)]"
    />
  );
}

export function DivisionCrest({ floor, size = 32, animated = true, locked = false, canvasFx = false, className }: Props) {
  const uid = useId().replace(/:/g, '');
  const reduced = useReducedMotion() ?? false;
  const idx = Math.max(0, Math.min(RANK_PALETTE.length - 1, Math.floor(floor)));
  const r = RANK_PALETTE[idx]!;
  // The art is drawn in four tones the surface picks (styles/tokens.css): deeper on a light surface, the
  // palette as written on a dark one, with the outline in the tone that separates it from what is behind.
  const c = { hi: 'var(--crest-hi)', mid: 'var(--crest-mid)', sh: 'var(--crest-sh)', dark: 'var(--crest-dark)' };
  // The outline never thins below about 0.8 px, however small the crest is drawn.
  const line = Math.max(idx === 0 ? 1.5 : 2.1, (0.8 * 140) / size);
  const meta = divisionMeta(idx);
  const anim = animated && !reduced && !locked && size >= 28;
  const id = (name: string) => `${uid}-${name}`;
  // Floors with a `gradient` in divisionMeta (Alphane) draw it across the crest; the rest use their palette.
  const g = meta.gradient;
  const stops = g
    ? { l: [g[0], g[1], g[2]], r: [g[2], g[1], g[0]], c: [g[0], g[1]] }
    : { l: [c.hi, c.mid, c.sh], r: [c.mid, c.sh, c.dark], c: [c.hi, c.mid] };

  let art: ReactNode;
  if (idx === 0) {
    // Bronze: Clean bare sculpted copper V-chevron
    art = (
      <>
        <polygon points="34,36 48,36 70,74 70,94" fill={`url(#${id('l')})`} />
        <polygon points="106,36 92,36 70,74 70,94" fill={`url(#${id('r')})`} />
        <polygon points="48,36 70,66 70,74" fill={c.dark} opacity="0.55" />
        <polygon points="92,36 70,66 70,74" fill={c.dark} opacity="0.75" />
        <polyline points="34,36 70,94 106,36" fill="none" stroke={c.hi} strokeWidth="1" opacity="0.55" />
      </>
    );
  } else if (idx === 1) {
    // Silver: Vertically split upward-flaring steel blades
    art = (
      <>
        <polygon points="36,28 52,32 63,56 63,94 48,80 46,52" fill={`url(#${id('l')})`} />
        <polygon points="104,28 88,32 77,56 77,94 92,80 94,52" fill={`url(#${id('r')})`} />
        <polygon points="36,28 52,32 54,48 42,42" fill="#FFFFFF" opacity="0.65" />
        <polygon points="104,28 88,32 86,48 98,42" fill={c.hi} opacity="0.35" />
      </>
    );
  } else if (idx === 2) {
    // Gold: Twin gold blades + outer shoulder spurs + center keystone diamond
    art = (
      <>
        <polygon points="28,24 52,34 62,58 62,98 46,84 42,50" fill={`url(#${id('l')})`} />
        <polygon points="112,24 88,34 78,58 78,98 94,84 98,50" fill={`url(#${id('r')})`} />
        <polygon points="28,24 44,44 36,52 24,36" fill={c.hi} />
        <polygon points="112,24 96,44 104,52 116,36" fill={c.mid} />
        <polygon points="70,28 80,44 70,62 60,44" fill={`url(#${id('c')})`} />
        {anim && (
          <g clipPath={`url(#${id('cp')})`}>
            <rect className="div-sheen" x="0" y="0" width="24" height="120" fill="#FFFFFF" opacity="0.45" />
          </g>
        )}
      </>
    );
  } else if (idx === 3) {
    // Platinum: Cradling lower titanium chevron + swept flanks + center spire
    art = (
      <>
        <polygon points="26,56 40,62 70,94 70,108" fill={`url(#${id('l')})`} />
        <polygon points="114,56 100,62 70,94 70,108" fill={`url(#${id('r')})`} />
        <polygon points="22,26 52,38 56,56 34,48" fill={`url(#${id('l')})`} />
        <polygon points="118,26 88,38 84,56 106,48" fill={`url(#${id('r')})`} />
        <polygon points="70,18 82,42 70,82 58,42" fill={`url(#${id('c')})`} />
        <polygon points="70,18 82,42 70,82" fill={c.sh} opacity="0.35" />
        {anim && (
          <g clipPath={`url(#${id('cp')})`}>
            <rect className="div-sheen" x="0" y="0" width="26" height="120" fill="#FFFFFF" opacity="0.5" />
          </g>
        )}
      </>
    );
  } else if (idx === 4) {
    // Diamond: Stepped horizontal crystal wing shelves + cut faceted core
    art = (
      <>
        <polygon points="12,34 44,34 54,54 24,52" fill={c.hi} />
        <polygon points="128,34 96,34 86,54 116,52" fill={`url(#${id('r')})`} />
        <polygon points="24,56 54,58 70,92 70,108 32,74" fill={`url(#${id('l')})`} />
        <polygon points="116,56 86,58 70,92 70,108 108,74" fill={`url(#${id('r')})`} />
        <polygon points="70,14 90,42 70,86 50,42" fill={`url(#${id('c')})`} />
        <polygon points="70,14 90,42 70,42" fill="#FFFFFF" opacity="0.75" />
        <polygon points="50,42 70,42 70,86" fill={c.mid} opacity="0.45" />
        {anim && (
          <g clipPath={`url(#${id('cp')})`}>
            <rect className="div-sheen" x="0" y="0" width="28" height="120" fill="#FFFFFF" opacity="0.55" />
          </g>
        )}
      </>
    );
  } else if (idx === 5) {
    // Spectre (Riso Magenta): lit magenta armor wings edged in Magenta + suspended core shard (obsidian wings vanished on the Dark page)
    art = (
      <>
        <polygon points="8,24 46,38 42,64 16,48" fill={`url(#${id('l')})`} stroke={c.mid} strokeWidth="1.6" />
        <polygon points="132,24 94,38 98,64 124,48" fill={`url(#${id('r')})`} stroke={c.mid} strokeWidth="1.6" />
        <polygon points="22,58 42,64 70,92 70,110" fill={`url(#${id('l')})`} />
        <polygon points="118,58 98,64 70,92 70,110" fill={`url(#${id('r')})`} />
        <polygon points="70,14 84,42 70,80 56,42" fill={`url(#${id('c')})`} />
        <polygon points="70,22 77,42 70,68 63,42" fill={c.mid} />
        {anim && (
          <g clipPath={`url(#${id('cp')})`}>
            <rect className="div-sheen" x="0" y="0" width="24" height="120" fill="#FFFFFF" opacity="0.48" />
          </g>
        )}
      </>
    );
  } else if (idx === 6) {
    // Jade: Brushed gold upper wingtips + emerald wings + elevated glowing emerald crown
    art = (
      <>
        <polygon points="6,20 40,28 32,46 12,38" fill="#F6D77B" />
        <polygon points="134,20 100,28 108,46 128,38" fill="#C9982E" />
        <polygon points="16,44 52,52 70,86 70,108 26,68" fill={`url(#${id('l')})`} />
        <polygon points="124,44 88,52 70,86 70,108 114,68" fill={`url(#${id('r')})`} />
        <polygon points="44,44 70,74 96,44 86,58 70,82 54,58" fill="#FBE082" />
        <polygon points="70,10 86,34 70,64 54,34" fill={`url(#${id('c')})`} />
        <polygon points="70,10 86,34 70,34" fill="#FFFFFF" opacity="0.65" />
        <polygon points="70,20 78,34 70,52 62,34" fill="#00E088" />
      </>
    );
  } else if (idx === 7) {
    // Terranova: Double-deck serrated obsidian & incandescent ember wings + core spire
    art = (
      <>
        <polygon points="4,18 46,32 38,50 10,36" fill={`url(#${id('l')})`} />
        <polygon points="136,18 94,32 102,50 130,36" fill={`url(#${id('r')})`} />
        <polygon points="12,44 52,54 46,72 18,62" fill="#210810" stroke={c.mid} strokeWidth="1.4" />
        <polygon points="128,44 88,54 94,72 122,62" fill="#210810" stroke={c.mid} strokeWidth="1.4" />
        <polygon points="28,68 48,74 70,96 70,114" fill={`url(#${id('l')})`} />
        <polygon points="112,68 92,74 70,96 70,114" fill={`url(#${id('r')})`} />
        <polygon points="70,8 88,42 70,86 52,42" fill={`url(#${id('c')})`} />
        <polygon points="70,24 79,44 70,72 61,44" fill="#1C060D" />
      </>
    );
  } else {
    // Alphane: Triple-tier prismatic cantilevered wings + towering summit prism
    art = (
      <>
        <polygon points="4,14 48,30 40,46 10,32" fill={`url(#${id('c')})`} stroke="#2A0769" strokeWidth="1.2" />
        <polygon points="136,14 92,30 100,46 130,32" fill={`url(#${id('c')})`} stroke="#2A0769" strokeWidth="1.2" />
        <polygon points="10,40 54,50 48,68 16,58" fill={`url(#${id('l')})`} stroke="#2A0769" strokeWidth="1.6" />
        <polygon points="130,40 86,50 92,68 124,58" fill={`url(#${id('l')})`} stroke="#2A0769" strokeWidth="1.6" />
        <polygon points="22,64 46,72 70,96 70,116" fill={`url(#${id('l')})`} />
        <polygon points="118,64 94,72 70,96 70,116" fill={`url(#${id('r')})`} />
        <polygon points="70,4 92,42 70,88 48,42" fill={`url(#${id('r')})`} stroke="#2A0769" strokeWidth="1.6" />
        <polygon points="70,12 84,42 70,78 56,42" fill={`url(#${id('c')})`} stroke="none" />
        <polygon points="70,12 84,42 70,42" fill="#FFFFFF" opacity="0.55" stroke="none" />
        <polygon points="70,26 76,42 70,64 64,42" fill="#FFFFFF" opacity="0.85" stroke="none" />
      </>
    );
  }

  const svg = (
    <svg
      width={size}
      height={size}
      viewBox="0 0 140 120"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      className={canvasFx ? `relative z-10 ${className ?? ''}` : className}
      data-crest={meta.id}
      style={{ opacity: locked ? 0.36 : 1, flexShrink: 0, '--crest-hi-n': r.hi, '--crest-mid-n': r.mid, '--crest-sh-n': r.sh, '--crest-dark-n': r.dark } as CSSProperties}
    >
      <defs>
        <linearGradient id={id('l')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={stops.l[0]} />
          <stop offset="0.55" stopColor={stops.l[1]} />
          <stop offset="1" stopColor={stops.l[2]} />
        </linearGradient>
        <linearGradient id={id('r')} x1="1" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={stops.r[0]} />
          <stop offset="0.6" stopColor={stops.r[1]} />
          <stop offset="1" stopColor={stops.r[2]} />
        </linearGradient>
        <linearGradient id={id('c')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="0.45" stopColor={stops.c[0]} />
          <stop offset="1" stopColor={stops.c[1]} />
        </linearGradient>
        <clipPath id={id('cp')}>
          <rect x="0" y="0" width="140" height="120" />
        </clipPath>
      </defs>
      <g stroke="var(--crest-key)" strokeWidth={line} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>
        {art}
      </g>
    </svg>
  );

  if (!canvasFx) return svg;

  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      {!reduced && !locked && <CrestCanvas floor={idx} active={animated} />}
      {svg}
    </span>
  );
}
