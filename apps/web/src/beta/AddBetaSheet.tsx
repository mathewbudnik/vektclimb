// Add beta: pick a video, say whether it's a send or a try, post. Posting again replaces your clip on this climb.
import type { BetaKind } from '@vekt/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RemixIcon } from '../design/remixIcons';
import { ApiError } from '../session';
import { NO_POSTER, TOO_BIG, WRONG_TYPE, clipContentType, clipLength, clipProblem, readClip } from './media';
import { invalidateBeta, uploadBeta } from './useBeta';

type Props = { climbId: string; name: string; sentHere: boolean; onClose: () => void };

type Picked = { file: File; durationMs: number; poster: Blob | null; posterUrl: string | null };

const KINDS: { value: BetaKind; label: string }[] = [
  { value: 'send', label: 'Send' },
  { value: 'try', label: 'Try' },
];

/** 48,213,000 → "48"; under 10 MB keeps a decimal, and a file that rounds to nothing reads "<0.1". */
const mb = (bytes: number) => {
  if (bytes >= 10_000_000) return String(Math.round(bytes / 1_000_000));
  const tenths = (bytes / 1_000_000).toFixed(1);
  return tenths === '0.0' && bytes > 0 ? '<0.1' : tenths;
};

/** The server's refusals read as the same lines the sheet shows before posting. */
export function postError(err: unknown): { text: string; clipProblem: boolean } {
  if (err instanceof ApiError && err.status === 413) return { text: TOO_BIG, clipProblem: true };
  if (err instanceof ApiError && err.status === 415) return { text: WRONG_TYPE, clipProblem: true };
  if (err instanceof ApiError && err.status === 403 && err.code === 'suspended') return { text: 'Your account can’t post right now.', clipProblem: false };
  if (err instanceof ApiError && err.status === 404 && err.code === 'climb_not_found') return { text: 'This climb is no longer on the wall.', clipProblem: false };
  if (err instanceof ApiError && err.status === 503 && err.code === 'disabled') return { text: 'Beta isn’t available right now.', clipProblem: false };
  return { text: 'Couldn’t post. Try again.', clipProblem: false };
}

export function AddBetaSheet({ climbId, name, sentHere, onClose }: Props) {
  const qc = useQueryClient();
  const titleId = useId();
  const input = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [reading, setReading] = useState(false);
  const [kind, setKind] = useState<BetaKind>(sentHere ? 'send' : 'try');
  const [progress, setProgress] = useState<{ sent: number; total: number } | null>(null);
  const [error, setError] = useState<{ text: string; clipProblem: boolean } | null>(null);
  const uploading = progress !== null;
  const upload = useRef<AbortController | null>(null);
  /** Counts picks, so only the latest one's read lands; 0 once the sheet is gone. */
  const pickId = useRef(0);

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    input.current?.click(); // the sheet opens from a tap, so the picker may open with it
    return () => {
      pickId.current = 0;
      upload.current?.abort();
    };
  }, []);

  /** Closing mid-upload cancels it: a stalled upload never traps you behind the sheet. */
  const close = useCallback(() => {
    upload.current?.abort();
    onClose();
  }, [onClose]);

  useEffect(() => () => void (picked?.posterUrl && URL.revokeObjectURL(picked.posterUrl)), [picked]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      close();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [close]);

  async function pick(file: File | undefined) {
    if (!file) return;
    const id = ++pickId.current;
    setError(null);
    setReading(true);
    // A type we won't take isn't worth reading: the sheet says so straight away.
    const { durationMs, poster } = clipContentType(file) ? await readClip(file) : { durationMs: 0, poster: null };
    if (id !== pickId.current) return; // a newer pick, or the sheet closed: no poster URL is made, so none leaks
    setPicked({ file, durationMs, poster, posterUrl: poster ? URL.createObjectURL(poster) : null });
    setReading(false);
  }

  async function post() {
    if (!picked) return;
    setError(null);
    setProgress({ sent: 0, total: picked.file.size });
    const controller = new AbortController();
    upload.current = controller;
    try {
      await uploadBeta(
        { climbId, file: picked.file, kind, durationMs: picked.durationMs, poster: picked.poster },
        (sent, total) => setProgress({ sent, total }),
        controller.signal,
      );
      await invalidateBeta(qc, climbId);
      onClose();
    } catch (err) {
      if (controller.signal.aborted) return; // you cancelled: the sheet is already closing
      setError(postError(err));
      setProgress(null);
    } finally {
      if (upload.current === controller) upload.current = null;
    }
  }

  const problem = picked ? clipProblem(picked.file, picked.durationMs) : null;
  const blocked = problem ?? (error?.clipProblem ? error.text : null);

  return createPortal(
    // Taps in here stay here: React events bubble through portals to the row behind.
    <div onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
      <div aria-hidden="true" onClick={close} className="fixed inset-0 z-40 bg-black/40" />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-beta-add-sheet
        className="fixed inset-x-0 bottom-0 z-50 rounded-t-2xl bg-bg px-4 pt-2 pb-[max(1.625rem,env(safe-area-inset-bottom))] lg:inset-x-auto lg:right-0 lg:w-[440px]"
      >
        <div aria-hidden="true" className="mx-auto mb-3 h-[5px] w-9 rounded-full bg-hair" />
        <h2 ref={heading} id={titleId} tabIndex={-1} className="text-[17px] font-semibold outline-none">
          Beta for {name}
        </h2>
        <input ref={input} type="file" accept="video/*" hidden onChange={(e) => void pick(e.target.files?.[0])} />

        <div className="my-4 flex items-center gap-3">
          <button
            type="button"
            aria-label={picked ? 'Choose another video' : 'Choose a video'}
            disabled={uploading}
            onClick={() => input.current?.click()}
            className={`vekt-press relative grid h-[120px] w-[84px] shrink-0 place-items-center overflow-hidden rounded-[10px] ${
              picked ? `${picked.posterUrl ? 'bg-black' : NO_POSTER} text-white` : 'border border-hair text-fg'
            }`}
          >
            {picked ? (
              <>
                {picked.posterUrl && <img src={picked.posterUrl} alt="" className="absolute inset-0 size-full object-cover" />}
                <RemixIcon name="play" filled className="relative size-[22px] opacity-90" />
                {picked.durationMs > 0 && <span className="absolute right-[5px] bottom-1 text-[11px] font-medium tabular-nums">{clipLength(picked.durationMs)}</span>}
              </>
            ) : (
              <span className="flex flex-col items-center gap-1 text-[12px] font-medium">
                <RemixIcon name="videoAdd" className="size-[22px]" />
                Add beta
              </span>
            )}
          </button>
          {picked && (
            <p className="min-w-0 text-[13px] text-fg-muted tabular-nums">
              <b className="mb-0.5 block truncate text-[15px] font-medium text-fg">{picked.file.name}</b>
              {picked.durationMs > 0 ? `${clipLength(picked.durationMs)} · ` : ''}
              {mb(picked.file.size)} MB
            </p>
          )}
        </div>

        <div role="radiogroup" aria-label="Send or try" className="mb-2 grid grid-cols-2 rounded-full border border-hair p-[3px]">
          {KINDS.map((k) => (
            <button
              key={k.value}
              type="button"
              role="radio"
              aria-checked={kind === k.value}
              data-beta-kind={k.value}
              disabled={uploading}
              onClick={() => setKind(k.value)}
              className={`vekt-press h-[34px] rounded-full text-[14px] ${kind === k.value ? 'bg-tile font-semibold text-fg' : 'font-medium text-fg-muted'}`}
            >
              {k.label}
            </button>
          ))}
        </div>

        {blocked ? (
          <p role="alert" data-beta-problem className="mt-4 text-[15px] font-medium">
            {blocked}
          </p>
        ) : progress ? (
          <div className="mt-3.5" aria-live="polite">
            <div className="h-1 overflow-hidden rounded-full bg-hair">
              <div className="h-full rounded-full bg-bar transition-[width]" style={{ width: `${progress.total ? (progress.sent / progress.total) * 100 : 0}%` }} />
            </div>
            <p className="mt-1.5 text-[13px] text-fg-muted tabular-nums">
              Uploading · {mb(progress.sent)} of {mb(progress.total)} MB
            </p>
            <button type="button" data-beta-cancel onClick={close} className="vekt-press -ml-2 mt-2 inline-flex min-h-11 items-center px-2 text-[15px] font-medium underline underline-offset-4">
              Cancel
            </button>
          </div>
        ) : (
          <>
            {error && (
              <p role="alert" className="mt-4 text-[15px] font-medium">
                {error.text}
              </p>
            )}
            <button type="button" data-beta-post disabled={!picked || reading} onClick={() => void post()} className="vekt-cta mt-4 h-[46px] w-full text-[15px]">
              Post beta
            </button>
          </>
        )}
        <p className="mt-3 text-[13px] text-fg-muted">Up to 60 seconds. Climbers signed in to VEKT can watch it. Delete it any time from the clip.</p>
      </section>
    </div>,
    document.body,
  );
}
