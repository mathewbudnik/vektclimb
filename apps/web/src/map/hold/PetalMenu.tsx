// The press-and-hold menu around a climb on the map: three frosted-glass petals (Flash, Send, Try) and the
// climb's grade in the middle, over a soft veil. Looks and motion follow the owner-approved prototype
// docs/prototypes/flick-log/template.html (a radial menu in the manner of Pinterest's, in iOS-style glass).
// Pointer-only: the wall sheet stays the accessible way to log, so the layer is aria-hidden.
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useTransform, type MotionValue } from 'motion/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { HOUSE_CURVE } from '../../design/curves';
import { GradeSquircle } from '../../design/GradeSquircle';
import { RemixIcon, type RemixName } from '../../design/remixIcons';
import type { Pt } from '../model';
import { BOX, GROW, type PetalLayout } from './petalLayout';
import './petal.css';

export type PetalMenuState = {
  /** The climb's centre in the layer's px. */
  origin: Pt;
  layout: PetalLayout;
  grade: string;
  /** Hold colour hex. */
  hold: string;
  hold2?: string | null;
  /** Per petal (flash, send, try): false draws it faded and unpickable. */
  enabled: [boolean, boolean, boolean];
  /** The climb's wall, as the map names it. */
  wallName?: string;
  /**
   * Map-first only (2026-12-14): the zone's colour. Set, the petals are the glass kit's (design/glass.css) and the
   * petal under the finger and the ring round the grade take this colour; unset, the flick-log prototype's grey glass.
   */
  accent?: string | null;
  /** At a gym playing Territory: what each petal does to the wall. `line` stands under its name, `end` once a finger is on it. */
  does?: { line: string | null; end: string | null }[];
  /** Leaves the map sharp behind the petals, so the wall can be seen to change. */
  clear?: boolean;
  /** How wide the climb's mark is on the map, px. */
  chip?: number;
  /** Pressed size of the climb's mark over the size it has in the middle of the dial: the middle starts there. */
  from?: number;
};

/** Text on a petal filled with the zone's colour (climbsheet/zoneTint.ts ON_ACCENT). */
const ON_ACCENT = '#101113';

const NAMES = { flash: 'Flash', send: 'Send', try: 'Try' } as const;
const ICONS: Record<'flash' | 'send' | 'try', RemixName> = { flash: 'flashlight', send: 'check', try: 'add' };
const CLIP_BOX = 'absolute inset-0';
/** Quicker than the house spring, and as steady: it follows a finger. */
const SWING = { type: 'spring', stiffness: 700, damping: 48 } as const;

/** The part of the one highlight that is over this petal: it swings round the climb, and each petal's own outline cuts it. The words stay still and turn dark at its edge. */
function Swing({ turn, angle, path, colour, children }: { turn: MotionValue<number>; angle: number; path: string; colour: string; children: ReactNode }) {
  const rotate = useTransform(turn, (t) => t - angle);
  const back = useTransform(rotate, (t) => -t);
  return (
    <motion.div className={CLIP_BOX} style={{ rotate, transformOrigin: `${BOX}px ${BOX}px` }}>
      <div className={CLIP_BOX} style={{ clipPath: `path("${path}")`, WebkitClipPath: `path("${path}")`, background: `var(--gk-sheen), linear-gradient(${colour}, ${colour})` }}>
        <motion.div className={CLIP_BOX} style={{ rotate: back, transformOrigin: `${BOX}px ${BOX}px` }}>{children}</motion.div>
      </div>
    </motion.div>
  );
}

export function PetalMenu({ menu, hover }: { menu: PetalMenuState | null; hover: number | null }) {
  const calm = useReducedMotion();
  // The stagger belongs to the entrance only: once the petals are in, a hover grows at once.
  const [entered, setEntered] = useState(false);
  // An exiting petal still finishes its animation after the menu is gone; that must not count as an entrance.
  const open = useRef(false);
  open.current = menu !== null;
  useEffect(() => {
    if (!menu) setEntered(false);
  }, [menu]);
  // A disabled petal is never picked, so hovering one dims nothing.
  const picking = hover !== null && (menu?.enabled[hover] ?? true);
  const accent = menu?.accent ?? null;
  // One highlight for the three petals: it lights where the finger first lands, then swings from petal to petal.
  const turn = useMotionValue(0);
  const lit = useMotionValue(0);
  const aim = menu?.clear && picking && hover !== null ? menu.layout.petals[hover]!.angle : null;
  useEffect(() => {
    if (aim === null) return void animate(lit, 0, { duration: 0.1 });
    if (lit.get() < 0.05 || calm) turn.jump(aim);
    else animate(turn, aim, SWING);
    animate(lit, 1, { duration: calm ? 0 : 0.08 });
  }, [aim, calm]);
  return (
    <div aria-hidden="true" className="vekt-petals pointer-events-none absolute inset-0">
      <AnimatePresence>
        {menu && (
          <>
            <motion.div
              key="veil"
              data-petal-veil
              className="absolute inset-0"
              style={menu.clear ? { background: 'rgba(18, 18, 20, 0.18)' } : { background: 'var(--veil)', backdropFilter: 'blur(5px)', WebkitBackdropFilter: 'blur(5px)' }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 0.2 } }}
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
            />
            <motion.div
              key="menu"
              data-petal-menu
              data-side={menu.layout.side > 0 ? 'east' : 'west'}
              className="absolute"
              style={{ left: menu.origin[0], top: menu.origin[1] }}
              initial={{ opacity: 1 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: menu.clear ? { duration: 0.04, delay: 0.14 } : { duration: 0.12 } }}
            >
              {menu.layout.petals.map((petal, i) => {
                const enabled = menu.enabled[i] ?? true;
                const picked = hover === i && enabled;
                const rest = menu.clear ? 1 : !enabled ? 0.38 : picking && !picked ? 0.72 : 1;
                // Clear: the three start as one, on Send, and open like a fan. The words go with them and stay level.
                const fan = menu.clear && !calm ? menu.layout.petals[1].angle - petal.angle : 0;
                const words = (dark: boolean) => (
                  <motion.div
                    initial={{ rotate: -fan }}
                    animate={{ rotate: 0 }}
                    transition={HOUSE_CURVE}
                    className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-px whitespace-nowrap text-fg"
                    style={{ left: petal.label[0], top: petal.label[1], opacity: menu.clear && !enabled ? 0.35 : 1, ...(accent && dark ? { color: ON_ACCENT } : {}) }}
                  >
                    <RemixIcon name={ICONS[petal.action]} className="size-[26px]" />
                    <b data-petal-label={dark && menu.clear ? undefined : ''} className="text-[15px] leading-[1.2] font-semibold">
                      {NAMES[petal.action]}
                    </b>
                    {menu.does?.[i]?.line && (
                      <span data-petal-does={dark && menu.clear ? undefined : ''} className={`text-[13px] leading-[16px] font-medium tabular-nums ${dark ? '' : 'text-fg-muted'}`}>
                        {menu.does[i]!.line}
                      </span>
                    )}
                    {picked && (menu.does ? menu.does[i]!.end !== null : true) && (
                      <small className="text-[10.5px] leading-[14px] text-fg-muted" style={accent ? { color: 'rgb(16 17 19 / 0.7)' } : undefined}>
                        {menu.does?.[i]?.end ?? 'Release to log'}
                      </small>
                    )}
                  </motion.div>
                );
                return (
                  <motion.div
                    key={petal.action}
                    data-petal={petal.action}
                    data-petal-hover={picked || undefined}
                    data-petal-disabled={!enabled || undefined}
                    className="absolute"
                    style={{ left: -BOX, top: -BOX, width: BOX * 2, height: BOX * 2, transformOrigin: `${BOX}px ${BOX}px` }}
                    initial={calm ? { opacity: 0 } : menu.clear ? { scale: 0.8, rotate: fan, opacity: 0 } : { scale: 0.55, opacity: 0 }}
                    animate={{ scale: !calm && picked && !menu.clear ? GROW : 1, rotate: 0, opacity: rest }}
                    // The picked petal goes into the climb; the others only go.
                    exit={menu.clear && picked && !calm ? { scale: 0.5, opacity: 0, transition: { duration: 0.16, ease: 'easeOut' } } : { opacity: 0, transition: { duration: menu.clear ? 0.08 : 0.12 } }}
                    transition={menu.clear ? { ...HOUSE_CURVE, opacity: { duration: 0.06 } } : { ...HOUSE_CURVE, delay: calm || entered ? 0 : i * 0.03 }}
                    onAnimationComplete={() => open.current && setEntered(true)}
                  >
                    <div
                      className={CLIP_BOX}
                      style={{
                        clipPath: `path("${petal.path}")`,
                        WebkitClipPath: `path("${petal.path}")`,
                        opacity: picked ? 0.3 : 0.22,
                        transform: 'translateY(8px)',
                      }}
                    >
                      <div className={CLIP_BOX} style={{ background: '#121214' }} />
                    </div>
                    <div
                      className={CLIP_BOX}
                      data-petal-glass={accent ? 'kit' : undefined}
                      style={{
                        clipPath: `path("${petal.path}")`,
                        WebkitClipPath: `path("${petal.path}")`,
                        ...(accent
                          ? {
                              // The glass kit's control: its tint and sheen, its blur; the picked petal in the zone's colour.
                              background: picked && !menu.clear ? `var(--gk-sheen), linear-gradient(${accent}, ${accent})` : `var(--gk-sheen), linear-gradient(${menu.clear ? '#26262b, #26262b' : 'var(--gk-fill), var(--gk-fill)'})`,
                              ...(menu.clear ? {} : { backdropFilter: 'var(--gk-blur)', WebkitBackdropFilter: 'var(--gk-blur)' }),
                            }
                          : {
                              background: picked ? 'linear-gradient(150deg, var(--h1), var(--h2))' : 'linear-gradient(150deg, var(--g1), var(--g2))',
                              backdropFilter: 'blur(20px) saturate(170%)',
                              WebkitBackdropFilter: 'blur(20px) saturate(170%)',
                            }),
                      }}
                    >
                      <div
                        className={CLIP_BOX}
                        style={{
                          background: `radial-gradient(120px 120px at ${petal.glow[0]}px ${petal.glow[1]}px, ${accent ? 'rgb(255 255 255 / 0.16)' : 'var(--g1)'}, transparent 70%)`,
                          opacity: menu.clear || (accent && picked) ? 0 : 0.6,
                        }}
                      />
                    </div>
                    {words(picked && !menu.clear)}
                    {menu.clear && accent && (
                      <motion.div className={CLIP_BOX} style={{ opacity: lit, clipPath: `path("${petal.path}")`, WebkitClipPath: `path("${petal.path}")` }}>
                        <Swing turn={turn} angle={petal.angle} path={petal.path} colour={accent}>{words(true)}</Swing>
                      </motion.div>
                    )}
                  </motion.div>
                );
              })}
              <motion.div
                data-petal-core
                className="absolute"
                style={{ left: 0, top: 0, x: '-50%', y: '-50%' }}
                initial={calm ? { opacity: 0 } : menu.from ? { scale: menu.from, opacity: 1 } : { scale: 0.45, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={menu.clear ? { opacity: 0, transition: { duration: 0.08 } } : undefined}
                transition={HOUSE_CURVE}
              >
                <div
                  className="rounded-[15px] border-[3px] border-solid border-white"
                  style={{
                    outline: `9px solid color-mix(in srgb, ${accent ?? menu.hold} ${accent ? 40 : 26}%, transparent)`,
                    boxShadow: '0 6px 20px rgba(18, 18, 20, 0.28)',
                  }}
                >
                  <GradeSquircle
                    grade={menu.grade}
                    hold={menu.hold}
                    hold2={menu.hold2}
                    className="!h-9 !min-w-[54px] !rounded-[12px] !text-[17px]"
                  />
                </div>
              </motion.div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
