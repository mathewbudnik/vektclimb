// /setter/$gym/walls/$wall/line (admins, gyms run in VEKT, walls added in VEKT): move, turn or redraw a wall's line on the
// gym floor. The climbs already placed on the wall go with it, each keeping its place along the wall.
import { useNavigate, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { clampToFrame, faceOf, moveLine, turnLine, type GymDrawing as Drawing } from '@vekt/shared';
import { SetterError, useRefreshSetter, useSetterGym } from '../api';
import { saveWallLine, useAdminWalls, useGymDrawing } from '../apiAdmin';
import { Note, SetterShell, primary } from '../SetterShell';
import { GymDrawing } from './GymDrawing';

type Pt = [number, number];
type Mode = 'move' | 'turn' | 'redraw';

const pill = 'inline-flex min-h-11 items-center rounded-full border border-hair-strong px-4 text-[15px] font-semibold disabled:opacity-40';
const tab = (on: boolean) => `${pill} ${on ? 'bg-fg text-bg' : ''}`;
const MODES: [Mode, string][] = [['move', 'Move'], ['turn', 'Turn'], ['redraw', 'Redraw']];
export const REDRAW_HELP = 'Climbs run from the first point you tap.';
const SEEDED = 'This wall’s shape comes from the gym map. Ask VEKT to change it.';

/** A line can be saved once it has two points. */
export const canSaveLine = (line: Pt[]): boolean => line.length >= 2;

/** The editor itself: the drawing, the three modes and Save. `drawing.walls` holds the other walls only. */
export function WallLineEditor({ drawing, saved, busy, error, onSave }: { drawing: Drawing; saved: Pt[]; busy: boolean; error: string | null; onSave: (line: Pt[]) => void }) {
  const [mode, setMode] = useState<Mode>('move');
  const [line, setLine] = useState<Pt[]>(saved);
  const [big, setBig] = useState(false);
  const step = big ? 10 : 1;
  const nudge = (dx: number, dy: number) => setLine((l) => (moveLine(l, dx * step, dy * step) as Pt[]).map(clampToFrame));
  const turn = (deg: number) => setLine((l) => (turnLine(l, deg) as Pt[]).map(clampToFrame));
  const noLine = line.length < 2; // nothing to move or turn yet
  const pick = (m: Mode) => {
    setMode(m);
    if (m === 'redraw' && mode !== 'redraw') setLine([]);
  };
  const hint =
    mode === 'move' ? `Nudge the line ${step} ${step === 1 ? 'unit' : 'units'} at a time.`
    : mode === 'turn' ? 'Turn the line about its middle.'
    : line.length === 0 ? 'Tap where the wall starts.'
    : line.length === 1 ? 'Tap where it ends, or where it turns.'
    : `${line.length} points. Tap again to add a turn.`;

  return (
    <div className="flex flex-col gap-4 px-4 py-4 lg:max-w-3xl lg:px-8">
      <div className="flex gap-2" role="group" aria-label="How to change the line">
        {MODES.map(([m, label]) => (
          <button key={m} type="button" className={tab(mode === m)} aria-pressed={mode === m} onClick={() => pick(m)}>
            {label}
          </button>
        ))}
      </div>
      <p className="text-[15px] text-fg-muted" aria-live="polite">
        {hint} Climbs already on the wall keep their place along it.
      </p>
      <GymDrawing
        drawing={drawing}
        line={line}
        ghost={mode === 'redraw' ? saved : undefined}
        startLabel={mode === 'redraw'}
        onTap={(p) => {
          if (mode !== 'redraw') return;
          const q = clampToFrame(p);
          setLine((l) => (l.length >= 20 || (l.length > 0 && Math.hypot(q[0] - l[l.length - 1]![0], q[1] - l[l.length - 1]![1]) < 1) ? l : [...l, q]));
        }}
      />
      {mode === 'redraw' && <p className="text-[15px] text-fg-muted">{REDRAW_HELP}</p>}
      {mode === 'move' && (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            <button type="button" className={pill} disabled={noLine} onClick={() => nudge(0, -1)}>Up</button>
            <button type="button" className={pill} disabled={noLine} onClick={() => nudge(0, 1)}>Down</button>
            <button type="button" className={pill} disabled={noLine} onClick={() => nudge(-1, 0)}>Left</button>
            <button type="button" className={pill} disabled={noLine} onClick={() => nudge(1, 0)}>Right</button>
          </div>
          <label className="flex min-h-11 items-center gap-3 text-[15px]">
            <input type="checkbox" role="switch" className="size-5 accent-fg" checked={big} onChange={(e) => setBig(e.target.checked)} />
            Shift: move 10 at a time
          </label>
        </div>
      )}
      {mode === 'turn' && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={pill} disabled={noLine} onClick={() => turn(-90)}>−90°</button>
          <button type="button" className={pill} disabled={noLine} onClick={() => turn(-15)}>−15°</button>
          <button type="button" className={pill} disabled={noLine} onClick={() => turn(15)}>+15°</button>
          <button type="button" className={pill} disabled={noLine} onClick={() => turn(90)}>+90°</button>
        </div>
      )}
      {mode === 'redraw' && (
        <div className="flex gap-2">
          <button type="button" className={pill} disabled={line.length === 0} onClick={() => setLine((l) => l.slice(0, -1))}>Undo last point</button>
          <button type="button" className={pill} disabled={line.length === 0} onClick={() => setLine([])}>Clear the line</button>
        </div>
      )}
      <div>
        <button type="button" className={pill} onClick={() => { setLine(saved); setMode('move'); }}>Back to the saved line</button>
      </div>
      {error && <p className="text-[15px] text-ink-vermilion-text" role="alert">{error}</p>}
      <button type="button" className={`${primary} self-start`} disabled={busy || !canSaveLine(line)} onClick={() => onSave(line)}>
        Save line
      </button>
    </div>
  );
}

export function WallLineScreen() {
  const { gym: slug, wall: wallId } = useParams({ strict: false }) as { gym: string; wall: string };
  const gym = useSetterGym(slug);
  const isAdmin = gym.data?.role === 'admin';
  const walls = useAdminWalls(slug, isAdmin);
  const drawing = useGymDrawing(slug, isAdmin);
  const refresh = useRefreshSetter();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const back = { to: `/setter/${slug}/walls`, label: 'Back to walls' };
  const title = 'Edit wall line';
  if (gym.isPending) return <SetterShell title={title} back={back}><Note>Loading…</Note></SetterShell>;
  if (gym.isError || !gym.data) return <SetterShell title={title}><Note>You don’t have access to this gym.</Note></SetterShell>;
  const g = gym.data;
  const shell = { slug: g.slug, name: g.name, role: g.role };
  if (!isAdmin) return <SetterShell gym={shell} title={title} back={back}><Note>Only admins can change a wall’s line.</Note></SetterShell>;
  if (!g.runByVekt) return <SetterShell gym={shell} title={title} back={back}><Note>This gym is still run in Plastic. Wall lines can be changed once VEKT runs it.</Note></SetterShell>;
  if (!walls.data || !drawing.data) return <SetterShell gym={shell} title={title} back={back}><Note>{walls.isError || drawing.isError ? 'The wall didn’t load. Try again.' : 'Loading…'}</Note></SetterShell>;
  const wall = walls.data.walls.find((w) => w.id === wallId);
  const mine = drawing.data.walls.find((w) => w.id === wallId);
  if (!wall || !mine) return <SetterShell gym={shell} title={title} back={back}><Note>That wall isn’t in this gym.</Note></SetterShell>;
  if (!wall.editable) return <SetterShell gym={shell} title={wall.shown} back={back}><Note>{SEEDED}</Note></SetterShell>;

  const others: Drawing = { ...drawing.data, walls: drawing.data.walls.filter((w) => w.id !== wallId) };
  const save = async (line: Pt[]) => {
    setBusy(true);
    setError(null);
    try {
      await saveWallLine(wallId, line);
      await refresh();
      void navigate({ to: '/setter/$gym/walls', params: { gym: slug } });
    } catch (e) {
      const code = e instanceof SetterError ? e.code : '';
      setError(
        code === 'line_too_short' ? 'The line is too short to be a wall. Make it longer.'
        : code === 'seeded_wall' ? SEEDED
        : 'That didn’t save. Try again.',
      );
      setBusy(false);
    }
  };
  return (
    <SetterShell gym={shell} title={wall.shown} back={back}>
      <WallLineEditor drawing={others} saved={faceOf(mine.polyline as Pt[]) as Pt[]} busy={busy} error={error} onSave={(l) => void save(l)} />
    </SetterShell>
  );
}
