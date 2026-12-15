// Lab prototype (throwaway): the hold menu's three petals with other names on them, for moving around the gym.
// A copy of map/hold/PetalMenu.tsx's markup and motion, because that component fixes its names (Flash, Send, Try),
// its "Release to log" line and its grade core. The geometry (petalLayout), the picking (pickPetal) and the glass
// (petal.css) are the app's own, imported.
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { ReactNode } from 'react';
import type { Pt } from '../../map/model';
import { BOX, GROW, type PetalLayout } from '../../map/hold/petalLayout';
import '../../map/hold/petal.css';

export type PlaceMenu = { origin: Pt; layout: PetalLayout };
export type PlaceItem = { id: string; name: string; icon: ReactNode };

const SPRING = { type: 'spring', bounce: 0, visualDuration: 0.22 } as const;
const CLIP_BOX = 'absolute inset-0';

export function PlacePetals({ menu, hover, items }: { menu: PlaceMenu | null; hover: number | null; items: [PlaceItem, PlaceItem, PlaceItem] }) {
  const calm = useReducedMotion();
  return (
    <div aria-hidden="true" className="vekt-petals pointer-events-none absolute inset-0">
      <AnimatePresence>
        {menu && (
          <>
            <motion.div
              key="veil"
              className="absolute inset-0"
              style={{ background: 'var(--veil)', backdropFilter: 'blur(5px)', WebkitBackdropFilter: 'blur(5px)' }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 0.2 } }}
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
            />
            <motion.div key="menu" data-place-menu className="absolute" style={{ left: menu.origin[0], top: menu.origin[1] }} exit={{ opacity: 0, transition: { duration: 0.12 } }}>
              {menu.layout.petals.map((petal, i) => {
                const item = items[i]!;
                const picked = hover === i;
                const rest = hover !== null && !picked ? 0.72 : 1;
                return (
                  <motion.div
                    key={item.id}
                    data-place-petal={item.id}
                    data-petal-hover={picked || undefined}
                    className="absolute"
                    style={{ left: -BOX, top: -BOX, width: BOX * 2, height: BOX * 2, transformOrigin: `${BOX}px ${BOX}px` }}
                    initial={calm ? { opacity: 0 } : { scale: 0.55, opacity: 0 }}
                    animate={{ scale: !calm && picked ? GROW : 1, opacity: rest }}
                    exit={{ opacity: 0, transition: { duration: 0.12 } }}
                    transition={{ ...SPRING, delay: calm || hover !== null ? 0 : i * 0.03 }}
                  >
                    <div
                      className={CLIP_BOX}
                      style={{
                        clipPath: `path("${petal.path}")`,
                        WebkitClipPath: `path("${petal.path}")`,
                        background: picked ? 'linear-gradient(150deg, var(--h1), var(--h2))' : 'linear-gradient(150deg, var(--g1), var(--g2))',
                        backdropFilter: 'blur(20px) saturate(170%)',
                        WebkitBackdropFilter: 'blur(20px) saturate(170%)',
                      }}
                    />
                    <div
                      className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-px whitespace-nowrap text-fg"
                      style={{ left: petal.label[0], top: petal.label[1] }}
                    >
                      {item.icon}
                      <b data-petal-label className="text-[15px] leading-[1.2] font-semibold">
                        {item.name}
                      </b>
                    </div>
                  </motion.div>
                );
              })}
              <motion.div
                className="vekt-petal-glass absolute size-7 rounded-full"
                style={{ left: 0, top: 0, x: '-50%', y: '-50%' }}
                initial={calm ? { opacity: 0 } : { scale: 0.45, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={SPRING}
              />
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
