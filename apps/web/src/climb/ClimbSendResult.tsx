// The line under Log send after a send (territory-core plan, step 1). Game off, or before the server answers: the
// plain line the wall sheet uses. Game on and answered: the XP and what the send did to the wall, and the capture
// moment over the page when it took the wall from someone. Nothing here comes before Done, so logging is as fast
// with the game on as off.
import { isGymSlug, type GymSlug, type InkId } from '@vekt/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { gymStateKey } from './ClimbRaceLine';
import { fetchGym, noRetryIfMissing } from '../gym/fetchGym';
import { useGameOn } from '../gym/useGameOn';
import { useGym } from '../gym/GymContext';
import { CaptureMoment } from '../log/CaptureMoment';
import { GymMap } from '../map/GymMap';
import { SHEET_FRAC } from '../map/WallSheet';
import { captureView } from '../log/capture';
import { clockTime } from '../map/territoryCopy';
import { climberHex, readableInk } from '../map/print';
import { LogResultLine, type LogResult } from '../map/WallSheet';
import { useMe } from '../session';
import { sendResult } from './sendResult';

export function ClimbSendResult({ result, climbId, wallId, wallName, gymSlug, what }: { result: LogResult; climbId: string; wallId: string; wallName: string; gymSlug: string; /** "Green V6", for the capture moment's first line. */ what: string }) {
  const gameOn = useGameOn();
  const me = useMe().data;
  const { info } = useGym();
  const gym = useQuery({ queryKey: ['gym', gymSlug], queryFn: () => fetchGym(gymSlug as GymSlug), retry: noRetryIfMissing, staleTime: 60_000, enabled: gameOn && isGymSlug(gymSlug) });
  // The answer whose capture moment was closed: a later send can play its own.
  const [closed, setClosed] = useState<unknown>(null);
  // A saved send moved the race: the line above Log send reads it again.
  const qc = useQueryClient();
  const synced = result.outcome?.status === 'synced';
  useEffect(() => {
    if (gameOn && synced) void qc.invalidateQueries({ queryKey: gymStateKey(gymSlug) });
  }, [gameOn, synced, result.outcome, qc, gymSlug]);
  const perSend = gym.data?.gym.config.atTierPoints ?? 100;
  const r = gameOn && me ? sendResult(result.outcome, { wallId, wallName, me: me.id, perSend, step: gym.data?.gym.config.handicap?.step }) : null;
  if (!r) return <LogResultLine result={result} gameOn={false} />;

  const names = new Map((gym.data?.walls ?? []).map((w) => [w.id, w.name]));
  const startedAt = Date.now();
  const took = r.took && closed !== result.outcome ? captureView({ wallId, wallName }, result.outcome, perSend, startedAt, (id) => names.get(id) ?? id) : null;
  const viewer = { userId: me!.id, crewUserIds: new Set([me!.id]) };
  return (
    <>
      <p data-send-result role="status" className="flex flex-col gap-0.5 tabular-nums">
        {r.xp !== null && r.xp > 0 && <span className="text-[22px] leading-none font-medium">+{r.xp} XP</span>}
        {r.line && (
          <span data-send-line className="text-[15px] text-fg">
            {r.line}
          </span>
        )}
      </p>
      {took && gym.data && (
        // Above the page and under the capture panel: the wall in its new ink, framed in the half the panel leaves.
        <div data-capture-map aria-hidden="true" inert className="fixed inset-0 z-[59] bg-bg">
          <GymMap
            payload={gym.data}
            layers={result.outcome?.status === 'synced' ? (result.outcome.walls ?? []) : []}
            flips={new Map([[wallId, 1]])}
            selectedWallId={wallId}
            pickedClimbId={climbId}
            onSelectWall={() => undefined}
            viewer={viewer}
            view="individual"
            sheetUp={false}
            freeArea={(size) => [16, 64, size[0] - 16, size[1] * (1 - SHEET_FRAC) - 8]}
            still
          />
        </div>
      )}
      {took && (
        <CaptureMoment
          view={took}
          sendLine={[what, clockTime(startedAt)].join(' · ')}
          fromHex={readableInk(climberHex(took.fromId, took.fromInk as InkId | null, viewer))}
          gymName={info.name}
          onContinue={() => setClosed(result.outcome)}
        />
      )}
    </>
  );
}
