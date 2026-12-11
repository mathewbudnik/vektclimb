// One spray wall (/spray/$wallId): its name, angle and photo, the problems on it, and for the gym's staff the panel to add and publish a photo.
// Game-free. `SprayWallView` is router-free (tests render it).
import { useParams, useRouter } from '@tanstack/react-router';
import type { SprayWallPage } from '@vekt/shared';
import { useState, type ReactNode } from 'react';
import { Frame } from '../design/Frame';
import { BackButton } from '../gympage/GymPageLoading';
import { TEXT_BUTTON } from '../lists/styles';
import { useMe } from '../session';
import { signedOut } from './api';
import { HoldUsePhoto } from './HoldUsePhoto';
import { offlineCached } from './browseCopy';
import { angleLine } from './copy';
import { pastLink } from './resetCopy';
import { FootPresets } from './FootPresets';
import { ProblemBrowser } from './ProblemBrowser';
import { StaffPhotoPanel } from './StaffPhotoPanel';
import { WallLists } from './WallLists';
import { usePhotoUrl } from './usePhotoUrl';
import { useSprayWall } from './useSpray';

/** A same-tab link that goes through the router on a plain click. */
function A({ href, go, className, children, ...rest }: { href: string; go: (href: string) => void; className: string; children: ReactNode } & Record<`data-${string}`, string | undefined>) {
  return (
    <a
      href={href}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        go(href);
      }}
      className={className}
      {...rest}
    >
      {children}
    </a>
  );
}

const Quiet = ({ children }: { children: ReactNode }) => <div className="flex flex-col items-start gap-3 px-4 py-6">{children}</div>;

type PhotoUrl = ReturnType<typeof usePhotoUrl>;

function Photo({ page, photoUrl: { url, failed, retry }, onShowProblems }: { page: SprayWallPage; photoUrl: PhotoUrl; onShowProblems: (holdId: string) => void }) {
  const { wall, gym } = page;
  const photo = wall.photo;
  if (!photo) return page.canEdit ? <p className="px-4 py-6 text-[15px] text-fg-muted">No photo yet.</p> : null;
  if (url)
    return (
      <HoldUsePhoto
        photo={photo}
        url={url}
        alt={`Photo of ${wall.name}, the ${wall.angleDeg}° spray wall at ${gym.name}`}
        staff={page.canEdit && wall.status === 'published'}
        onShowProblems={onShowProblems}
      />
    );
  if (failed)
    return (
      <Quiet>
        <p role="alert" className="text-[17px] font-semibold">Couldn't load the photo.</p>
        <button type="button" onClick={retry} className={TEXT_BUTTON}>Try again</button>
      </Quiet>
    );
  return (
    <div className="grid w-full place-items-center bg-tile text-[15px] text-fg-muted" style={{ aspectRatio: `${photo.width} / ${photo.height}`, maxHeight: '70dvh' }} aria-busy="true">
      Loading the photo
    </div>
  );
}

function Loaded({ page, go, offline }: { page: SprayWallPage; go: (href: string) => void; offline: boolean }) {
  const userId = useMe().data?.id;
  const { wall, gym } = page;
  // One photo fetch for the page: the photo and every thumbnail in the list use this URL.
  const photoUrl = usePhotoUrl(wall.photo?.id ?? null);
  // Staff's `Show these problems` on the hold use readout narrows the list below to one hold.
  const [holdRequest, setHoldRequest] = useState<{ hold: string; n: number } | null>(null);
  return (
    <article data-spray-wall-page={wall.id} className="flex flex-col pb-6">
      <p className="px-4 pt-3 pb-3 text-[15px] text-fg-muted">
        {angleLine(wall.angleDeg)} · {gym.name}
        {page.canEdit && wall.status === 'draft' ? ' · Draft' : ''}
      </p>
      {offline && !(wall.status === 'published' && wall.photo) && <p role="status" className="px-4 pb-2 text-[13px] text-fg-muted">{offlineCached}</p>}
      <Photo page={page} photoUrl={photoUrl} onShowProblems={(hold) => setHoldRequest((r) => ({ hold, n: (r?.n ?? 0) + 1 }))} />
      {wall.status === 'published' && wall.photo && (
        <>
          <div className="px-2 pt-2">
            <A href={`/spray/${encodeURIComponent(wall.id)}/new`} go={go} className={TEXT_BUTTON} data-set-problem="">Set a problem</A>
          </div>
          <WallLists wallId={wall.id} offline={offline} go={go} />
          <ProblemBrowser wall={wall} gym={gym} photo={wall.photo} url={photoUrl.url} go={go} userId={userId} holdRequest={holdRequest} />
          {page.pastCount > 0 && (
            <div className="px-2 pt-2">
              <A href={`/spray/${encodeURIComponent(wall.id)}/past`} go={go} className={TEXT_BUTTON} data-past-versions="">{pastLink(page.pastCount)}</A>
            </div>
          )}
        </>
      )}
      {page.canEdit && <FootPresets wallId={wall.id} />}
      {page.canEdit && <StaffPhotoPanel page={page} go={go} onRetired={() => go('/')} />}
    </article>
  );
}

/** The screen for one wall id. Router-free: links go through `go`, the back control comes in as `back`. */
export function SprayWallView({ wallId, go, back }: { wallId: string; go: (href: string) => void; back?: ReactNode }) {
  const me = useMe();
  const user = me.data ?? undefined;
  const ok = user?.profileComplete === true;
  const q = useSprayWall(wallId, ok);
  const offline = (typeof navigator !== 'undefined' && navigator.onLine === false) || q.error instanceof TypeError;

  let body: ReactNode;
  if ((!me.isPending && !me.isError && !ok) || signedOut(q.error))
    body = (
      <Quiet>
        <p className="text-[17px] leading-[1.4]">Sign in to see this spray wall.</p>
        <A href="/onboarding" go={go} className="vekt-cta text-[15px]">{user ? 'Finish profile' : 'Sign in'}</A>
      </Quiet>
    );
  else if (offline && !q.data)
    body = (
      <Quiet>
        <p role="status" className="text-[17px] leading-[1.4]">You're offline. The spray wall needs a connection.</p>
        <button type="button" onClick={() => void q.refetch()} className={TEXT_BUTTON}>Try again</button>
      </Quiet>
    );
  else if (q.data) body = <Loaded page={q.data} go={go} offline={offline} />;
  else if (q.data === null)
    body = (
      <Quiet>
        <p data-spray-missing className="text-[17px] leading-[1.4]">This spray wall isn't available.</p>
        <A href="/" go={go} className={TEXT_BUTTON}>Back to the map</A>
      </Quiet>
    );
  else if (me.isPending || q.isPending)
    body = <Quiet><p className="text-[15px] text-fg-muted" aria-busy="true">Loading the spray wall</p></Quiet>;
  else
    body = (
      <Quiet>
        <p role="alert" className="text-[17px] font-semibold">Couldn't load the spray wall.</p>
        <button type="button" onClick={() => void q.refetch()} className={TEXT_BUTTON}>Try again</button>
      </Quiet>
    );

  return (
    <Frame title={q.data?.wall.name ?? 'Spray wall'} back={back}>
      <div className="absolute inset-0 flex flex-col overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-xl shrink-0 flex-col">{body}</div>
      </div>
    </Frame>
  );
}

export function SprayWallScreen() {
  const router = useRouter();
  const { wallId } = useParams({ from: '/spray/$wallId' });
  const go = (href: string) => void router.navigate({ href });
  return <SprayWallView wallId={wallId} go={go} back={<BackButton go={go} />} />;
}
