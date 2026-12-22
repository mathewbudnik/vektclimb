// The "For staff" panel on a spray wall: take or choose a photo, check the preview, publish it, edit the wall or retire it.
import type { SprayWallPage } from '@vekt/shared';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { pill } from '../design/pill';
import { publishError, uploadError } from './copy';
import { cancel, publishAndReset, resetWarning } from './resetCopy';
import { AddSprayWallSheet } from './AddSprayWallSheet';
import { usePhotoUrl } from './usePhotoUrl';
import { useSprayActions } from './useSpray';
import { GLASS_FILL_TAP, GLASS_TAP, sprayTextButton, sprayTitleWeight, useSprayGlass } from './glass';
import { GlassConfirm } from '../design/confirm';

export type Stage = 'idle' | 'preparing' | 'uploading' | 'publishing' | 'retiring';
type PhotoUrl = { url: string | null; failed: boolean; retry: () => void };

const RING = 'outline-hidden focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fg';
const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fg';
const TEXT_BUTTON = `vekt-press inline-flex min-h-11 items-center px-2 text-[15px] font-semibold underline underline-offset-4 ${FOCUS}`;
const PICK = `${pill} cursor-pointer has-[:disabled]:opacity-40 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-[-2px] has-[:focus-visible]:outline-fg`;
const PICK_GLASS = `${GLASS_TAP} has-[:disabled]:opacity-40 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-[-2px] has-[:focus-visible]:outline-fg`;
const STAGE_LINE: Partial<Record<Stage, string>> = { preparing: 'Preparing the photo', uploading: 'Uploading the photo', publishing: 'Publishing the photo', retiring: 'Retiring the wall' };

function PickButton({ label, capture, disabled, onPick }: { label: string; capture?: boolean; disabled: boolean; onPick: (file: File) => void }) {
  const glass = useSprayGlass();
  return (
    <label className={glass ? PICK_GLASS : PICK}>
      {label}
      <input
        type="file"
        accept="image/*"
        {...(capture ? { capture: 'environment' as const } : {})}
        disabled={disabled}
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) onPick(file);
        }}
      />
    </label>
  );
}

function DraftPreview({ photo, name, draftUrl }: { photo: { width: number; height: number }; name: string; draftUrl: PhotoUrl }) {
  if (draftUrl.url) return <img data-draft-photo src={draftUrl.url} width={photo.width} height={photo.height} alt={`New photo of ${name}, not published yet`} className="h-auto max-h-[50dvh] w-full bg-tile object-contain" />;
  if (draftUrl.failed)
    return (
      <div className="flex flex-col items-start">
        <p role="alert" className="text-[15px]">Couldn't load the photo.</p>
        <button type="button" onClick={draftUrl.retry} className={sprayTextButton(TEXT_BUTTON)}>Try again</button>
      </div>
    );
  return (
    <div className="grid w-full place-items-center bg-tile text-[13px] text-fg-muted" style={{ aspectRatio: `${photo.width} / ${photo.height}`, maxHeight: '50dvh' }}>
      Loading the photo
    </div>
  );
}

/** True when publishing would move problems or strand drafts: staff are shown the numbers first. */
export const needsResetConfirm = (reset: SprayWallPage['reset']): boolean => reset !== null && reset.problems + reset.sends + reset.drafts > 0;

function ResetWarning({ wall, reset, busy, onConfirm, onCancel }: { wall: string; reset: NonNullable<SprayWallPage['reset']>; busy: boolean; onConfirm: () => void; onCancel: () => void }) {
  const [title, ...rest] = resetWarning(wall, reset);
  // The alert takes focus, so it is read out; neither button is the default, and the one that resets is last in the tab order.
  const box = useRef<HTMLDivElement>(null);
  const glass = useSprayGlass();
  useEffect(() => box.current?.focus(), []);
  return (
    <div ref={box} tabIndex={-1} role="alert" data-reset-warning className="outline-hidden flex flex-col gap-2 border-y border-hair py-3">
      <p className="text-[15px] leading-[1.4] font-semibold">{title}</p>
      {rest.map((line) => (
        <p key={line} className="text-[15px] leading-[1.4]">{line}</p>
      ))}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button type="button" disabled={busy} onClick={onCancel} className={sprayTextButton(TEXT_BUTTON)}>{cancel}</button>
        <button type="button" data-publish-and-reset disabled={busy} onClick={onConfirm} className={glass ? GLASS_FILL_TAP : `${pill} px-5 ${RING}`}>{publishAndReset}</button>
      </div>
    </div>
  );
}

type BodyProps = {
  page: SprayWallPage;
  stage: Stage;
  error: string;
  confirmRetire: boolean;
  /** Publishing would reset the wall and the numbers are on screen: Publish and reset or Cancel. */
  confirmReset: boolean;
  onConfirmReset: () => void;
  onCancelReset: () => void;
  draftUrl: PhotoUrl;
  onPick: (file: File) => void;
  onPublish: () => void;
  onAskRetire: () => void;
  onCancelRetire: () => void;
  onRetire: () => void;
  onEdit: () => void;
  /** Opens the hold editor through the router; without it the link is a plain one. */
  go?: (href: string) => void;
};

/** The panel's markup, with its state passed in so it can be rendered (and checked) as it is. */
export function PanelBody({ page, stage, error, confirmRetire, confirmReset, onConfirmReset, onCancelReset, draftUrl, onPick, onPublish, onAskRetire, onCancelRetire, onRetire, onEdit, go }: BodyProps) {
  const busy = stage !== 'idle';
  // Map-first: Publish a filled glass pill, Retire the red glass confirm. Off: unchanged.
  const glass = useSprayGlass();
  const { wall, gym, draftPhoto } = page;
  const line = STAGE_LINE[stage];
  return (
    <section aria-labelledby="spray-staff" className="flex flex-col gap-3 border-t-8 border-tile px-4 pt-4 pb-6">
      <h2 id="spray-staff" tabIndex={-1} className={`text-[22px] leading-tight ${sprayTitleWeight()} outline-hidden`}>For staff</h2>
      <p className="text-[15px] leading-[1.4]">{wall.status === 'draft' ? "Draft: climbers can't see this wall yet." : 'Published. Climbers signed in to VEKT can see it.'}</p>
      <div className="flex flex-wrap gap-2">
        <PickButton label="Take a photo" capture disabled={busy} onPick={onPick} />
        <PickButton label="Choose a photo" disabled={busy} onPick={onPick} />
      </div>
      {line && <p role="status" className="text-[15px] text-fg-muted">{line}</p>}
      {draftPhoto && (
        <div className="flex flex-col gap-2">
          <DraftPreview photo={draftPhoto} name={wall.name} draftUrl={draftUrl} />
          {confirmReset && page.reset ? (
            <ResetWarning wall={wall.name} reset={page.reset} busy={busy} onConfirm={onConfirmReset} onCancel={onCancelReset} />
          ) : (
            <>
              <p className="text-[15px] leading-[1.4]">
                Check the photo shows only the wall, with no one in it. Climbers at {gym.name} will see it once you publish.
                {wall.photo ? ' It replaces the current photo.' : ''}
              </p>
              <button type="button" data-publish-photo disabled={busy} onClick={onPublish} className={glass ? `${GLASS_FILL_TAP} self-start` : `${pill} self-start px-5`}>
                Publish this photo
              </button>
            </>
          )}
        </div>
      )}
      {error && <p role="alert" className="text-[15px]">{error}</p>}
      <div className="flex flex-col items-start">
        {wall.photo && (
          <a
            href={`/spray/${encodeURIComponent(wall.id)}/holds`}
            data-mark-holds
            onClick={(e) => {
              if (!go || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
              e.preventDefault();
              go(`/spray/${encodeURIComponent(wall.id)}/holds`);
            }}
            className={sprayTextButton(`${TEXT_BUTTON} -ml-2`)}
          >
            Mark holds
          </a>
        )}
        <button type="button" onClick={onEdit} className={sprayTextButton(`${TEXT_BUTTON} -ml-2`)}>Edit name or angle</button>
        {confirmRetire && glass ? (
          <div role="group" aria-label="Retire this wall" className="flex flex-col gap-2 self-stretch pt-1">
            <p className="text-[15px] font-semibold">Retire {wall.name}? Climbers won't see it any more, and it can't be brought back in the app.</p>
            <GlassConfirm yes="Retire" no="Cancel" busy={busy} onYes={onRetire} onNo={onCancelRetire} />
          </div>
        ) : confirmRetire ? (
          <div role="group" aria-label="Retire this wall" className="flex flex-col gap-1 pt-1">
            <p className="text-[15px] font-semibold">Retire {wall.name}? Climbers won't see it any more, and it can't be brought back in the app.</p>
            <div className="flex items-center gap-2">
              <button type="button" disabled={busy} onClick={onRetire} className={`${pill} border-red px-4 text-red ${FOCUS}`}>Retire</button>
              <button type="button" disabled={busy} onClick={onCancelRetire} className={sprayTextButton(TEXT_BUTTON)}>Cancel</button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={onAskRetire} className={sprayTextButton(`${TEXT_BUTTON} -ml-2 text-fg-muted`)}>Retire this wall</button>
        )}
      </div>
    </section>
  );
}

/** `onRetired` runs once the wall is retired (the screen leaves it). */
export function StaffPhotoPanel({ page, go, onRetired }: { page: SprayWallPage; go?: (href: string) => void; onRetired: () => void }) {
  const actions = useSprayActions();
  const draftUrl = usePhotoUrl(page.draftPhoto?.id ?? null);
  const [stage, setStage] = useState<Stage>('idle');
  const [error, setError] = useState('');
  const [confirmRetire, setConfirmRetire] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [editing, setEditing] = useState(false);
  const unmounted = useRef(new AbortController());
  useEffect(() => {
    const c = new AbortController();
    unmounted.current = c;
    return () => c.abort();
  }, []);

  async function run(next: Stage, work: () => Promise<unknown>, word: (e: unknown) => string) {
    setError('');
    setStage(next);
    try {
      await work();
    } catch (e) {
      setError(word(e));
      return false;
    } finally {
      setStage('idle');
    }
    return true;
  }

  const publish = () => page.draftPhoto && void run('publishing', () => actions.publish(page.wall.id, page.draftPhoto!.id), publishError);

  const body: ReactNode = (
    <PanelBody
      page={page}
      stage={stage}
      error={error}
      confirmRetire={confirmRetire}
      confirmReset={confirmReset}
      onConfirmReset={() => {
        setConfirmReset(false);
        publish();
        // The warning is gone and the photo is publishing: focus goes to the panel's heading rather than to nothing.
        setTimeout(() => document.getElementById('spray-staff')?.focus(), 0);
      }}
      onCancelReset={() => {
        setConfirmReset(false);
        setTimeout(() => document.querySelector<HTMLElement>('[data-publish-photo]')?.focus(), 0);
      }}
      draftUrl={draftUrl}
      onPick={(file) => (setConfirmReset(false), void run('preparing', () => actions.upload(page.wall.id, file, setStage, unmounted.current.signal), uploadError))}
      onPublish={() => (needsResetConfirm(page.reset) ? setConfirmReset(true) : publish())}
      onAskRetire={() => setConfirmRetire(true)}
      onCancelRetire={() => setConfirmRetire(false)}
      onRetire={() => void run('retiring', () => actions.retire(page.wall.id), () => "Couldn't retire the wall. Check your connection and try again.").then((ok) => {
        if (!ok) return;
        onRetired();
        void actions.retired();
      })}
      onEdit={() => setEditing(true)}
      go={go}
    />
  );
  return (
    <>
      {body}
      {editing && <AddSprayWallSheet slug={page.gym.slug} wall={page.wall} angleLocked={page.angleLocked} onDone={() => setEditing(false)} onClose={() => setEditing(false)} />}
    </>
  );
}
