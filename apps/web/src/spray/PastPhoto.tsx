// One old photo of a wall (/spray/$wallId/past/$photoId) with the problems that were set on it. They are kept as they were set, and
// climbers can still open and log them. No `Set a problem` here: new problems go on the current photo. Game-free.
// `PastPhotoView` is router-free.
import { useParams, useRouter } from '@tanstack/react-router';
import type { SprayPhotoHistory } from '@vekt/shared';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { SprayFrame, sprayTextButton, sprayTitleWeight } from './glass';
import { TEXT_BUTTON } from '../lists/styles';
import { useMe } from '../session';
import { signedOut } from './api';
import { HoldUsePhoto } from './HoldUsePhoto';
import { PastLink, PastQuiet } from './PastVersions';
import { ProblemBrowser } from './ProblemBrowser';
import { backToWall, pastAlt, pastMissing, pastPhotoNote, pastPhotoTitle, pastTitle } from './resetCopy';
import { SprayBack } from './SprayBack';
import { usePhotoUrl } from './usePhotoUrl';
import { usePhotoHistory } from './useReset';
import { useSprayWall } from './useSpray';

type Entry = SprayPhotoHistory['photos'][number];
export type PastPhotoState = { kind: 'photo'; photo: Entry } | { kind: 'redirect' } | { kind: 'missing' };

/** What the page does for this id: show an old photo from the viewer's list, send the current photo's id to the wall, or say it isn't available. */
export function pastPhotoState(photos: Entry[], photoId: string): PastPhotoState {
  const photo = photos.find((p) => p.id === photoId);
  if (!photo) return { kind: 'missing' };
  return photo.current ? { kind: 'redirect' } : { kind: 'photo', photo };
}

type Go = (href: string, opts?: { replace?: boolean }) => void;

function Loaded({ wallId, photo, go }: { wallId: string; photo: Entry; go: Go }) {
  const me = useMe();
  const page = useSprayWall(wallId, true).data;
  const { url, failed, retry } = usePhotoUrl(photo.id);
  const [holdRequest, setHoldRequest] = useState<{ hold: string; n: number } | null>(null);
  const to = photo.replacedAt ?? photo.publishedAt;
  const ratio = { aspectRatio: `${photo.width} / ${photo.height}`, maxHeight: '70dvh' };
  return (
    <article data-past-photo={photo.id} className="flex flex-col pb-6">
      <h2 className={`px-4 pt-3 text-[22px] leading-tight ${sprayTitleWeight()}`}>{pastPhotoTitle(photo.publishedAt, to)}</h2>
      <p className="px-4 pt-1 pb-3 text-[15px] leading-[1.4] text-fg-muted">{pastPhotoNote(to)}</p>
      {url ? (
        <HoldUsePhoto
          photo={photo}
          url={url}
          alt={pastAlt(page?.wall.name ?? 'the wall', photo.publishedAt, to)}
          staff={page?.canEdit === true}
          onShowProblems={(hold) => setHoldRequest((r) => ({ hold, n: (r?.n ?? 0) + 1 }))}
        />
      ) : failed ? (
        <PastQuiet>
          <p role="alert" className="text-[17px] font-semibold">Couldn't load the photo.</p>
          <button type="button" onClick={retry} className={sprayTextButton(TEXT_BUTTON)}>Try again</button>
        </PastQuiet>
      ) : (
        <div className="grid w-full place-items-center bg-tile text-[15px] text-fg-muted" style={ratio} aria-busy="true">Loading the photo</div>
      )}
      {/* Only the wall's id is needed, so the list doesn't wait on (or vanish with) the wall's own read. */}
      <ProblemBrowser wall={{ id: wallId }} photo={photo} url={url} go={go} userId={me.data?.id} remember={false} holdRequest={holdRequest} />
    </article>
  );
}

export function PastPhotoView({ wallId, photoId, go, back }: { wallId: string; photoId: string; go: Go; back?: ReactNode }) {
  const me = useMe();
  const user = me.data ?? undefined;
  const ok = user?.profileComplete === true;
  const q = usePhotoHistory(wallId, ok);
  const wallHref = `/spray/${encodeURIComponent(wallId)}`;
  const state: PastPhotoState | null = q.data ? pastPhotoState(q.data.photos, photoId) : null;
  const redirect = state?.kind === 'redirect';
  // The wall's own current photo has no past page: replace this entry with the wall, so Back doesn't land here again.
  useEffect(() => {
    if (redirect) go(wallHref, { replace: true });
  }, [redirect, go, wallHref]);

  let body: ReactNode;
  if ((!me.isPending && !me.isError && !ok) || signedOut(q.error))
    body = (
      <PastQuiet>
        <p className="text-[17px] leading-[1.4]">Sign in to see this spray wall.</p>
        <PastLink href="/onboarding" go={go} className={sprayTextButton('vekt-cta text-[15px]')}>{user ? 'Finish profile' : 'Sign in'}</PastLink>
      </PastQuiet>
    );
  else if (state?.kind === 'photo') body = <Loaded wallId={wallId} photo={state.photo} go={go} />;
  else if (redirect) body = <PastQuiet><p className="text-[15px] text-fg-muted" aria-busy="true">Opening the wall</p></PastQuiet>;
  else if (state?.kind === 'missing' || q.data === null)
    body = (
      <PastQuiet>
        <p data-past-missing className="text-[17px] leading-[1.4]">{pastMissing}</p>
        <PastLink href={wallHref} go={go} className={sprayTextButton(TEXT_BUTTON)}>{backToWall}</PastLink>
      </PastQuiet>
    );
  else if (q.isError)
    body = (
      <PastQuiet>
        <p role="alert" className="text-[17px] font-semibold">{q.error instanceof TypeError ? "You're offline. Past versions need a connection." : "Couldn't load this past version."}</p>
        <button type="button" onClick={() => void q.refetch()} className={sprayTextButton(TEXT_BUTTON)}>Try again</button>
      </PastQuiet>
    );
  else body = <PastQuiet><p className="text-[15px] text-fg-muted" aria-busy="true">Loading the past version</p></PastQuiet>;

  return (
    <SprayFrame name="past-photo" title={pastTitle} back={back}>
      <div className="absolute inset-0 flex flex-col overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-xl shrink-0 flex-col">{body}</div>
      </div>
    </SprayFrame>
  );
}

export function PastPhotoScreen() {
  const router = useRouter();
  const { wallId, photoId } = useParams({ from: '/spray/$wallId/past/$photoId' });
  // Stable, so the replace-redirect effect in the view fires once.
  const go = useCallback<Go>((href, opts) => void router.navigate({ href, replace: opts?.replace === true }), [router]);
  return <PastPhotoView wallId={wallId} photoId={photoId} go={go} back={<SprayBack go={go} fallback={`/spray/${encodeURIComponent(wallId)}/past`} />} />;
}
