// The map's "Today · 3 sends" capsule: today's sends at this gym, opening today's session page.
// Counted from GET /api/me/weeks, which has no per-day tries, so tries are not shown. Nothing when signed out or before the first send of the day.
import { Link } from '@tanstack/react-router';
import { motion } from 'motion/react';
import { sessionId } from '@vekt/shared';
import { GlassLens } from '../design/GlassButton';
import { usePress } from '../design/press';
import { useGym } from '../gym/GymContext';
import { useMe } from '../session';
import { useWeeks } from '../sessions/useWeeks';

const MotionLink = motion.create(Link);

export function TodayCapsule() {
  const press = usePress();
  const me = useMe();
  const { slug } = useGym();
  const signedIn = me.data?.profileComplete === true;
  const weeks = useWeeks(signedIn);
  if (!me.data || !signedIn || !weeks.data) return null;
  // The newest session day at this gym in the current week; the server names days in the gym's timezone, so the device's date is only a check that it is today.
  const now = new Date();
  const device = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const today = weeks.data.weeks.flatMap((w) => w.sessionDays).find((d) => d.gym === slug && d.day === device);
  const sends = today?.ascentIds.length ?? 0;
  if (!today || sends === 0) return null;
  return (
    // A glass capsule on phones (design/glass.css .vekt-glass-m); plain text in the wide screen's bar.
    <MotionLink
      to="/session/$id"
      // motion.create(Link) drops the router's route types, so the params are checked here by hand.
      params={{ id: sessionId(me.data.id, slug, today.day) } as never}
      data-today-capsule
      data-pressed={press.state !== 'up' || undefined}
      data-lens=""
      animate={{ scale: press.scale }}
      transition={press.transition}
      {...press.handlers}
      className="vekt-glass-m vekt-cap-today text-[14px] font-medium whitespace-nowrap text-fg tabular-nums"
    >
      <GlassLens radius={22} pressed={press.state !== 'up'} />
      <span>
        Today · {sends} {sends === 1 ? 'send' : 'sends'}
      </span>
    </MotionLink>
  );
}
