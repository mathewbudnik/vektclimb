// The You sheet, opened from the map's M button: the halftone carried into a menu. A real halftone photo band
// (public/halftone, as on /welcome), three numbers set thin and big, each over a dot screen that fades out, and the last
// eight weeks as columns of dots. Very few words. The numbers are invented (data.ts ME).
import { motion } from 'motion/react';
import { RemixIcon } from '../../design/remixIcons';
import { ME } from './data';

const UNFOLD = { type: 'spring', bounce: 0.1, visualDuration: 0.34 } as const;

export function YouSheet({ light, onClose }: { light: boolean; onClose: () => void }) {
  const top = Math.max(...ME.weeks);
  return (
    <>
      <motion.div
        key="veil"
        className="absolute inset-0 z-40"
        style={{
          background: light ? 'rgb(255 255 255 / 0.4)' : 'rgb(18 18 20 / 0.5)',
        }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      />
      <motion.section
        data-you-sheet
        className="absolute inset-x-0 bottom-0 z-50 mx-auto flex max-h-[86%] w-full max-w-[460px] flex-col overflow-hidden rounded-t-[28px] bg-bg text-fg shadow-[0_-12px_40px_rgb(0_0_0/0.4)] lg:bottom-6 lg:rounded-[28px]"
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%', transition: { duration: 0.2 } }}
        transition={UNFOLD}
      >
        <div className="vekt-photo vekt-photo-poster relative h-[236px] shrink-0 text-white" data-photo="gym-reach">
          <i style={{ backgroundPosition: '50% 62%' }} />
          <button type="button" aria-label="Close" onClick={onClose} className="vekt-glass-photo absolute top-3.5 right-3.5 z-10 grid size-11 cursor-pointer place-items-center rounded-full">
            <RemixIcon name="close" className="size-5" />
          </button>
          <div className="absolute inset-x-5 bottom-3.5 z-10">
            <div className="text-[56px] leading-[0.9] font-extralight tracking-[-0.04em]">{ME.name}</div>
          </div>
        </div>
        <div className="grid grid-cols-3 px-3 pt-5">
          {(
            [
              [String(ME.sendsThisMonth), 'Sends this month'],
              [ME.hardest, 'Hardest'],
              [String(ME.walls), 'Walls'],
            ] as const
          ).map(([n, label], i) => (
            <div key={label} className="relative flex flex-col items-center px-1 pt-2 pb-1">
              <span className={`htm-numscreen htm-numscreen-${i}`} aria-hidden />
              <span className="relative text-[58px] leading-none font-extralight tracking-[-0.05em] tabular-nums">{n}</span>
              <span className="relative mt-2 text-center text-[13px] leading-tight text-fg-muted">{label}</span>
            </div>
          ))}
        </div>
        <div className="px-5 pt-7 pb-[max(22px,env(safe-area-inset-bottom))]">
          <div className="flex h-[92px] items-end justify-between gap-2" data-week-dots>
            {ME.weeks.map((n, i) => (
              <div
                key={i}
                className="htm-dotcol flex-1"
                style={{
                  height: `${Math.max(8, (n / top) * 100)}%`,
                  color: i === ME.weeks.length - 1 ? (light ? '#5A00D1' : '#B38BFF') : undefined,
                  opacity: i === ME.weeks.length - 1 ? 1 : 0.5,
                }}
              />
            ))}
          </div>
          <div className="mt-2 flex justify-between text-[13px] text-fg-muted">
            <span>8 weeks ago</span>
            <span className="text-fg">This week, {ME.weeks[ME.weeks.length - 1]} sends</span>
          </div>
        </div>
      </motion.section>
    </>
  );
}
