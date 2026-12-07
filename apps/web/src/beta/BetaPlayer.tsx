// The full-screen beta player: black in both themes, a bar per clip, tap the sides or swipe for the next.
// The "…" reports or blocks someone else's clip, or deletes yours.
import type { BetaClip } from '@vekt/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { RemixIcon, type RemixName } from '../design/remixIcons';
import { Avatar } from '../feed/cards/parts';
import { BlockStep, Sheet } from '../safety/PersonMenu';
import { useNameFor } from '../safety/useNameFor';
import { ReportSheet, SHEET_ACTION } from '../safety/ReportSheet';
import { clipLength } from './media';
import { apiUrl, deleteBeta, invalidateBeta, useBetaList } from './useBeta';

type Props = { climbId: string; name: string; startClipId?: string; onClose: () => void };

/** A report, block or delete step, held with the clip it was opened on (the list can move underneath). */
type Step = { kind: 'report' | 'block' | 'delete'; clip: BetaClip };

const SWIPE_PX = 40;
const AUTOPLAY_GRACE_MS = 800;
const DAY = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });

export const WONT_PLAY = 'This clip won’t play here.';

/** True the first time a clip errors: its link may just have expired, so the list is fetched again once to re-sign it. */
export function firstError(seen: Set<string>, clipId: string): boolean {
  if (seen.has(clipId)) return false;
  seen.add(clipId);
  return true;
}

/** The line over the black when a clip can't be decoded or its link is dead; the sides still step. */
export const WontPlay = () => (
  <p role="alert" className="pointer-events-none absolute inset-x-8 top-1/2 -translate-y-1/2 text-center text-[17px] leading-[1.4]">
    {WONT_PLAY}
  </p>
);

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

export function BetaPlayer({ climbId, name, startClipId, onClose }: Props) {
  const qc = useQueryClient();
  const nameFor = useNameFor();
  const list = useBetaList(climbId, true);
  const clips = list.data?.enabled ? list.data.clips : [];
  const [currentId, setCurrentId] = useState<string | null>(startClipId ?? null);
  const lastIndex = useRef(0);
  const [muted, setMuted] = useState(true);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(0);
  const [paused, setPaused] = useState(false);
  const [menu, setMenu] = useState(false);
  const [step, setStep] = useState<Step | null>(null);
  /** The video url that last failed to play; a re-signed (new) url gets another try. */
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const resigned = useRef(new Set<string>());
  const video = useRef<HTMLVideoElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const press = useRef<{ x: number; y: number } | null>(null);

  // The current clip by id; if it left the list (deleted, reported, blocked), the one now in its place.
  const found = clips.findIndex((c) => c.id === currentId);
  const index = found >= 0 ? found : Math.min(lastIndex.current, clips.length - 1);
  const clip = index >= 0 ? clips[index] : undefined;

  useEffect(() => {
    lastIndex.current = Math.max(0, index);
  }, [index]);

  const loaded = list.isSuccess;
  // Once nothing is left (and no report, block or delete sheet is still up), the player closes.
  useEffect(() => {
    if (loaded && clips.length === 0 && !step) onClose();
  }, [loaded, clips.length, step, onClose]);

  // A new clip starts from zero, whether stepped to or moved into place by a shrinking list.
  const clipId = clip?.id;
  useEffect(() => {
    setTime(0);
    setLength(0);
    setPaused(false);
    // Autoplay can be refused (low-power mode, sound on) without a pause event: look once it's had a moment.
    const check = setTimeout(() => setPaused(video.current?.paused ?? false), AUTOPLAY_GRACE_MS);
    return () => clearTimeout(check);
  }, [clipId]);

  useEffect(() => closeButton.current?.focus({ preventScroll: true }), []);

  const go = (delta: number) => {
    const next = clips[index + delta];
    if (!next) return;
    setMenu(false);
    setCurrentId(next.id);
  };

  // Escape closes the menu, then the player; arrows step. A report, block or delete sheet owns the keys while it's up.
  useEffect(() => {
    if (step) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (menu) setMenu(false);
        else onClose();
      } else if (e.target instanceof HTMLInputElement) return; // the seek bar's own arrows seek
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === 'ArrowRight') go(1);
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  });

  function onPointerDown(e: PointerEvent) {
    press.current = { x: e.clientX, y: e.clientY };
  }

  /** A swipe steps by direction; a tap on the left or right third steps, the middle plays or pauses. */
  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    const start = press.current;
    press.current = null;
    if (!start) return;
    if (menu) return setMenu(false);
    const dx = e.clientX - start.x;
    if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(e.clientY - start.y)) return go(dx < 0 ? 1 : -1);
    const { left, width } = e.currentTarget.getBoundingClientRect();
    const at = (e.clientX - left) / width;
    if (at < 1 / 3) go(-1);
    else if (at > 2 / 3) go(1);
    else {
      const v = video.current;
      if (v) void (v.paused ? v.play().catch(() => undefined) : v.pause());
    }
  }

  async function remove(target: BetaClip): Promise<void> {
    await deleteBeta(target.id);
    await invalidateBeta(qc, climbId);
  }

  const failed = clip !== undefined && clip.videoUrl === failedUrl;
  const shownName = clip ? nameFor(clip.userId, clip.name) : '';
  const who = clip?.own ? 'You' : shownName;
  const shown = length || (clip ? clip.durationMs / 1000 : 0);

  return createPortal(
    <div onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
      <div role="dialog" aria-modal="true" aria-label={`Beta for ${name}`} data-beta-player className="fixed inset-0 z-[35] overflow-hidden bg-black text-white select-none">
        {/* A phone-width column: unchanged on a phone, black either side on a desktop. */}
        <div className="relative mx-auto h-full w-full max-w-[480px]">
          {clip && (
            <video
              key={clip.id}
              ref={video}
              src={apiUrl(clip.videoUrl)}
              poster={clip.posterUrl ? apiUrl(clip.posterUrl) : undefined}
              autoPlay
              muted={muted}
              playsInline
              preload="auto"
              onLoadedMetadata={(e) => setLength(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
              onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
              onPlay={() => setPaused(false)}
              onPause={() => setPaused(true)}
              onEnded={() => go(1)}
              onError={() => {
                setFailedUrl(clip.videoUrl);
                if (firstError(resigned.current, clip.id)) void invalidateBeta(qc, climbId);
              }}
              className="absolute inset-0 size-full object-contain"
            />
          )}
          <div aria-hidden="true" onPointerDown={onPointerDown} onPointerUp={onPointerUp} className="absolute inset-0 grid touch-pan-y place-items-center">
            {/* Paused, or autoplay was refused: the middle third plays it. */}
            {clip && paused && !failed && <RemixIcon name="play" filled className="pointer-events-none size-14 opacity-85" />}
          </div>

          {failed && <WontPlay />}

          {/* Scrims keep the white type legible over bright footage. */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/70 to-transparent" />
          {clip && <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/85 to-transparent" />}

          <div className="absolute inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] flex gap-1">
            {clips.map((c, i) => (
              <span key={c.id} className={`h-0.5 flex-1 rounded-full ${i <= index ? 'bg-white' : 'bg-white/35'}`} />
            ))}
          </div>
          <div className="absolute inset-x-2 top-[max(1.5rem,calc(env(safe-area-inset-top)+0.75rem))] flex items-center justify-between text-[13px]">
            <button ref={closeButton} type="button" aria-label="Close" onClick={onClose} className="vekt-press grid size-11 place-items-center">
              <RemixIcon name="closeSmall" />
            </button>
            <span className="min-w-0 truncate">{name}</span>
            <button type="button" aria-label={muted ? 'Sound on' : 'Sound off'} aria-pressed={!muted} onClick={() => setMuted((m) => !m)} className="vekt-press grid size-11 place-items-center">
              <RemixIcon name={muted ? 'volumeMute' : 'volumeUp'} />
            </button>
          </div>

          {clip && (
            <div className="absolute inset-x-0 bottom-0 px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
              <div className="mb-3 grid grid-cols-[40px_1fr_44px] items-center gap-2.5">
                {clip.own ? (
                  <Avatar name={shownName} you />
                ) : (
                  <span aria-hidden="true" className="grid size-10 place-items-center rounded-full bg-[#2a2a2e] text-[14px] font-semibold">
                    {initials(shownName)}
                  </span>
                )}
                <span className="min-w-0">
                  <b className="block truncate text-[15px] font-semibold">{who}</b>
                  <small className="text-[13px] text-white/80">
                    {clip.kind === 'send' ? 'Sent' : 'Try'} · {DAY.format(clip.createdAt)}
                  </small>
                </span>
                <button
                  type="button"
                  aria-label="More for this clip"
                  aria-haspopup="menu"
                  aria-expanded={menu}
                  data-beta-more
                  onClick={() => setMenu((m) => !m)}
                  className="vekt-press grid size-11 place-items-center"
                >
                  <RemixIcon name="dotsThree" className="size-[22px]" />
                </button>
              </div>
              <input
                type="range"
                aria-label="Seek"
                min={0}
                max={shown || 1}
                step={0.1}
                value={Math.min(time, shown || 1)}
                onChange={(e) => {
                  if (video.current) video.current.currentTime = Number(e.target.value);
                }}
                className="block h-3 w-full cursor-pointer accent-white"
              />
              <div className="mt-1 flex justify-between text-[12px] text-white/75 tabular-nums">
                <span>{clipLength(time * 1000)}</span>
                <span>{clipLength(shown * 1000)}</span>
              </div>

              {menu && (
                <div role="menu" className="absolute right-3 bottom-[calc(100%-0.5rem)] w-[200px] overflow-hidden rounded-xl bg-[#1C1C1F] text-[15px]">
                  {clip.own ? (
                    <MenuItem icon="deleteBin" label="Delete clip" onSelect={() => setStep({ kind: 'delete', clip })} close={() => setMenu(false)} />
                  ) : (
                    <>
                      <MenuItem icon="flag" label="Report clip" onSelect={() => setStep({ kind: 'report', clip })} close={() => setMenu(false)} />
                      <MenuItem icon="forbid" label={`Block ${shownName}`} onSelect={() => setStep({ kind: 'block', clip })} close={() => setMenu(false)} />
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {step?.kind === 'report' && (
        <Sheet title="Report clip" onClose={() => setStep(null)}>
          <ReportSheet target={{ type: 'clip', id: step.clip.id }} onDone={() => setStep(null)} onSent={() => void invalidateBeta(qc, climbId)} />
        </Sheet>
      )}
      {step?.kind === 'block' && (
        <Sheet title={`Block ${nameFor(step.clip.userId, step.clip.name)}?`} onClose={() => setStep(null)}>
          <BlockStep
            userId={step.clip.userId}
            onBlocked={() => {
              void invalidateBeta(qc, climbId);
              setStep(null);
            }}
            onCancel={() => setStep(null)}
          />
        </Sheet>
      )}
      {step?.kind === 'delete' && (
        <Sheet title="Delete clip?" onClose={() => setStep(null)}>
          <DeleteStep onDelete={() => remove(step.clip)} onDone={() => setStep(null)} />
        </Sheet>
      )}
    </div>,
    document.body,
  );
}

function MenuItem({ icon, label, onSelect, close }: { icon: RemixName; label: string; onSelect: () => void; close: () => void }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={() => {
        close();
        onSelect();
      }}
      className="vekt-press flex min-h-12 w-full items-center gap-2.5 border-t border-[#2A2A2E] px-4 text-left first:border-t-0"
    >
      <RemixIcon name={icon} className="size-5" />
      <span className="min-w-0 truncate">{label}</span>
    </button>
  );
}

function DeleteStep({ onDelete, onDone }: { onDelete: () => Promise<void>; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run() {
    setBusy(true);
    setError('');
    try {
      await onDelete();
      onDone();
    } catch {
      setError('Couldn’t delete. Try again.');
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-[17px] leading-[1.4]">It goes for everyone, and can’t be undone.</p>
      {error && (
        <p role="alert" className="text-[15px] font-medium">
          {error}
        </p>
      )}
      <div className="-ml-2 flex gap-4">
        <button type="button" disabled={busy} onClick={() => void run()} className={`${SHEET_ACTION} font-semibold`}>
          Delete clip
        </button>
        <button type="button" onClick={onDone} className={SHEET_ACTION}>
          Cancel
        </button>
      </div>
    </div>
  );
}
