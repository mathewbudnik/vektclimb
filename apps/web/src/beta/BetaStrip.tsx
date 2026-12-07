// The beta under a picked climb row: Add beta, then a tile per clip (yours first). Taps open the player or the add sheet.
import type { BetaClip } from '@vekt/shared';
import { useState } from 'react';
import { RemixIcon } from '../design/remixIcons';
import { useNameFor } from '../safety/useNameFor';
import { AddBetaSheet } from './AddBetaSheet';
import { BetaPlayer } from './BetaPlayer';
import { NO_POSTER, clipLength } from './media';
import { apiUrl, useBetaList, useBetaStatus } from './useBeta';

type Props = {
  climbId: string;
  /** The row's name ("V4 Yellow"). */
  name: string;
  signedIn: boolean;
  /** You've sent this climb: the add sheet starts on Send. */
  sentHere: boolean;
};

const TILE = 'relative grid h-[104px] w-[72px] shrink-0 place-items-center overflow-hidden rounded-[10px]';

export function BetaStrip({ climbId, name, signedIn, sentHere }: Props) {
  const status = useBetaStatus();
  const list = useBetaList(climbId, signedIn && status.enabled);
  const [playing, setPlaying] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  if (!status.enabled) return null;
  if (!signedIn)
    return (
      <p data-beta-strip className="col-span-2 pb-3 pl-6 text-[13px] text-fg-muted">
        Sign in to watch beta
      </p>
    );
  if (!list.data?.enabled) return null;

  const clips = list.data.clips;
  return (
    <div data-beta-strip className="col-span-2 pb-3.5 pl-6">
      <div className="mb-2 flex items-baseline justify-between">
        <h3 className="text-[14px] font-semibold">Beta</h3>
        <span className="text-[13px] text-fg-muted tabular-nums">{clips.length === 1 ? '1 clip' : `${clips.length} clips`}</span>
      </div>
      <div className="-mr-4 flex gap-2 overflow-x-auto pr-4 [scrollbar-width:none]">
        <button
          type="button"
          data-beta-add
          aria-label={`Add beta for ${name}`}
          onClick={() => setAdding(true)}
          className={`vekt-press ${TILE} border border-hair text-[12px] font-medium text-fg`}
        >
          <span className="flex flex-col items-center gap-1">
            <RemixIcon name="videoAdd" className="size-[22px]" />
            Add beta
          </span>
        </button>
        {clips.map((clip) => (
          <ClipTile key={clip.id} clip={clip} onOpen={() => setPlaying(clip.id)} />
        ))}
      </div>
      {playing !== null && <BetaPlayer climbId={climbId} name={name} startClipId={playing} onClose={() => setPlaying(null)} />}
      {adding && <AddBetaSheet climbId={climbId} name={name} sentHere={sentHere} onClose={() => setAdding(false)} />}
    </div>
  );
}

function ClipTile({ clip, onOpen }: { clip: BetaClip; onOpen: () => void }) {
  const nameFor = useNameFor();
  const who = clip.own ? 'Your beta' : nameFor(clip.userId, clip.name);
  return (
    <button type="button" data-beta-clip={clip.id} aria-label={`Play beta by ${clip.own ? 'you' : who}`} onClick={onOpen} className="vekt-press w-[72px] shrink-0 text-left">
      <span className={`${TILE} ${clip.posterUrl ? 'bg-black' : NO_POSTER} text-white`}>
        {clip.posterUrl && <img src={apiUrl(clip.posterUrl)} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />}
        <RemixIcon name="play" filled className="relative size-[22px] opacity-90 drop-shadow" />
        {clip.kind === 'try' && (
          <span data-beta-try className="absolute top-1 left-[5px] rounded-md bg-black/45 px-1 text-[11px] font-medium">
            Try
          </span>
        )}
        {clip.durationMs > 0 && <span className="absolute right-[5px] bottom-1 text-[11px] font-medium tabular-nums drop-shadow">{clipLength(clip.durationMs)}</span>}
      </span>
      <span className={`mt-1 block truncate text-[12px] ${clip.own ? 'font-medium text-yours' : 'text-fg-muted'}`}>{who}</span>
    </button>
  );
}
