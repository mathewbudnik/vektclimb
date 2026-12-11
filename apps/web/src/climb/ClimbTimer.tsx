import { useEffect, useRef, useState } from 'react';
import { haptic, pressFeedback } from '../design/haptics';
import { FOCUS } from '../lists/styles';
import { IDLE, REST_PRESETS_MS, browserStorage, clockText, elapsedMs, isRunning, pause, remainingMs, start, startRest, timerStore, type TimerState } from './timer';

// K25: the rest timer on the climb page. Device-only: it never logs, never counts a try, never calls the server.
// One store for the page session. It is only touched inside effects and click handlers, never during render.
let store: ReturnType<typeof timerStore> | null = null;
const getStore = () => (store ??= timerStore(browserStorage()));

const CHIP = `vekt-chip px-3 text-[14px] ${FOCUS}`;

export function ClimbTimer({ climbId }: { climbId: string }) {
  // Read on the client when the component is created, so a tap never lands on a wrong idle. Server markup stays idle.
  const [s, setS] = useState<TimerState>(() => (typeof window === 'undefined' ? IDLE : getStore().read(climbId, Date.now())));
  const [now, setNow] = useState(() => (typeof window === 'undefined' ? 0 : Date.now()));
  const buzzedFor = useRef<number | null>(null);
  const prevLeft = useRef<number | null>(null);

  useEffect(() => {
    setS(getStore().read(climbId, Date.now()));
    setNow(Date.now());
  }, [climbId]);

  const left = remainingMs(s, now);
  const running = isRunning(s);
  const over = left === 0;

  // Ticks only while the stopwatch or the countdown is moving: not paused, not at zero.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') setNow(Date.now());
      else prevLeft.current = null;
    };
    document.addEventListener('visibilitychange', onVisible);
    const id = s.startedAt === null || over ? null : setInterval(() => setNow(Date.now()), 500);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      if (id !== null) clearInterval(id);
    };
  }, [s.startedAt, over]);

  useEffect(() => {
    const was = prevLeft.current;
    prevLeft.current = running && left !== null ? left : null;
    if (left === 0 && running && was !== null && was > 0 && document.visibilityState === 'visible' && buzzedFor.current !== s.startedAt) {
      buzzedFor.current = s.startedAt;
      haptic('commit');
    }
  }, [now]);

  const act = (next: TimerState) => {
    getStore().write(climbId, next);
    setS(next);
    setNow(Date.now());
  };

  const idle = !running && s.carriedMs === 0 && s.restMs === null;
  const status = over ? 'Rest over' : !running && !idle ? 'Paused' : left !== null ? 'Resting' : '';
  const button = (label: string, name: string, onClick: () => void) => (
    <button key={label} type="button" aria-label={name} onPointerDown={() => pressFeedback('tick')} onClick={onClick} className={CHIP}>
      {label}
    </button>
  );
  const rest = button('Rest 3:00', 'Rest 3:00, start a 3 minute rest', () => act(startRest(Date.now(), REST_PRESETS_MS[0])));
  const reset = button('Reset', 'Reset the timer', () => act(IDLE));

  return (
    <section data-climb-timer aria-label="Rest timer" className="flex flex-col gap-1 px-4 pt-4">
      <h2 className="text-[15px] font-semibold">Timer</h2>
      <p role="timer" className="text-[28px] font-semibold tabular-nums">
        {left === null ? clockText(elapsedMs(s, now)) : clockText(left, 'up')}
      </p>
      <p role="status" className="min-h-5 text-[13px] text-fg-muted">
        {status}
      </p>
      <div className="flex flex-wrap gap-2 pt-1">
        {idle ? (
          <>
            {button('Start', 'Start the timer', () => act(start(s, Date.now())))}
            {rest}
          </>
        ) : over ? (
          <>
            {reset}
            {rest}
          </>
        ) : running ? (
          <>
            {button('Pause', 'Pause the timer', () => act(pause(s, Date.now())))}
            {reset}
          </>
        ) : (
          <>
            {button('Resume', 'Resume the timer', () => act(start(s, Date.now())))}
            {reset}
          </>
        )}
      </div>
    </section>
  );
}
