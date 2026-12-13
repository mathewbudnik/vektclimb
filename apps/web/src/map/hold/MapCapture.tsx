// The capture moment over the climber map: a send logged from the hold menu took a wall from a real climber, so the
// panel the climb page plays (CaptureMoment) plays here too. The map stays as it is behind it; no second GymMap.
import { holdName, type GymPayload, type InkId } from '@vekt/shared';
import { sendResult } from '../../climb/sendResult';
import { CaptureMoment } from '../../log/CaptureMoment';
import { captureView } from '../../log/capture';
import type { LogOutcome } from '../../log/useLogQueue';
import { clockTime } from '../territoryCopy';
import { climberHex, readableInk } from '../print';
import type { MapLogClimb } from './useMapLog';

export type CaptureRun = { climb: MapLogClimb; outcome: LogOutcome; startedAt: number };

/** The run for a settled send, or null when it took nothing from anyone (or the game is off). */
export function captureRun(climb: MapLogClimb, outcome: LogOutcome, o: { gameOn: boolean; me: string | null; perSend: number }): CaptureRun | null {
  if (!o.gameOn || !o.me || outcome.status !== 'synced') return null;
  const r = sendResult(outcome, { wallId: climb.wallId, wallName: climb.wallName, me: o.me, perSend: o.perSend });
  return r?.took ? { climb, outcome, startedAt: Date.now() } : null;
}

export function MapCapture({ run, payload, gymName, me, onDone }: { run: CaptureRun; payload: GymPayload; gymName: string; me: string; onDone: () => void }) {
  const { climb, outcome, startedAt } = run;
  const names = new Map(payload.walls.map((w) => [w.id, w.name]));
  const view = captureView({ wallId: climb.wallId, wallName: climb.wallName }, outcome, payload.gym.config.atTierPoints ?? 100, startedAt, (id) => names.get(id) ?? id);
  if (!view) return null;
  const viewer = { userId: me, crewUserIds: new Set([me]) };
  return (
    <CaptureMoment
      view={view}
      sendLine={[[holdName(climb.hold), climb.grade].filter(Boolean).join(' '), clockTime(startedAt)].join(' · ')}
      fromHex={readableInk(climberHex(view.fromId, view.fromInk as InkId | null, viewer))}
      gymName={gymName}
      onContinue={onDone}
    />
  );
}
