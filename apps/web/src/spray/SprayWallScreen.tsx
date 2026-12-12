// One spray wall (/spray/$wallId): its climbs, a Create new climb button, and under ⋯ the wall photo, past versions and, for the gym's
// staff, the hold editor and the panel to add and publish a photo. A draft wall or one with no photo shows those tools on the page.
// Game-free. `SprayWallView` is router-free (tests render it).
import { useParams, useRouter } from '@tanstack/react-router';
import type { SprayWallPage } from '@vekt/shared';
import { useState, type ReactNode, useEffect, useRef } from 'react';
import { Frame } from '../design/Frame';
import { BackButton } from '../gympage/GymPageLoading';
import { TEXT_BUTTON } from '../lists/styles';
import { Sheet } from '../safety/PersonMenu';
import { useMe } from '../session';
import { signedOut } from './api';
import { HoldUsePhoto } from './HoldUsePhoto';
import { createClimb, offlineCached } from './browseCopy';
import { FOCUS_RING } from './chipStyle';
import { angleLine } from './copy';
import { pastLink } from './resetCopy';
import { FootPresets } from './FootPresets';
import { ProblemBrowser } from './ProblemBrowser';
import { StaffPhotoPanel } from './StaffPhotoPanel';
import { MenuRows, MoreButton, type MenuRow } from './OverflowMenu';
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

/** What the ⋯ of a wall page holds. Empty for a draft or photo-less wall: its tools are on the page. */
export function wallMenu(page: SprayWallPage): MenuRow[] {
  const { wall, canEdit, pastCount } = page;
  if (wall.status !== 'published' || !wall.photo) return [];
  const base = `/spray/${encodeURIComponent(wall.id)}`;
  return [
    ...(canEdit ? [{ key: 'holds', label: 'Mark holds', href: `${base}/holds` }] : []),
    { key: 'photo', label: canEdit ? 'Wall photo and hold use' : 'Wall photo' },
    ...(canEdit ? [{ key: 'manage', label: 'Manage wall', note: 'New photo, name and angle, foot rules, retire' }] : []),
    ...(pastCount > 0 ? [{ key: 'past', label: pastLink(pastCount), href: `${base}/past` }] : []),
  ];
}

type Panel = 'photo' | 'manage' | null;

const CloseRow = ({ children, onClose }: { children: ReactNode; onClose: () => void }) => (
  <div className="flex items-center justify-between gap-3 px-4">
    <p className="min-w-0 text-[15px] text-fg-muted">{children}</p>
    <button type="button" onClick={onClose} className={TEXT_BUTTON}>Close</button>
  </div>
);

/** The wall's own photo, zoomable, with staff's hold use under it. */
export function WallPhotoPanel({ page, photoUrl, onClose, onShowProblems }: { page: SprayWallPage; photoUrl: PhotoUrl; onClose: () => void; onShowProblems: (holdId: string) => void }) {
  return (
    <section data-wall-photo aria-label="Wall photo" className="flex flex-col border-b border-hair pb-3">
      <CloseRow onClose={onClose}>
        {angleLine(page.wall.angleDeg)} · {page.gym.name}
      </CloseRow>
      <Photo page={page} photoUrl={photoUrl} onShowProblems={onShowProblems} />
    </section>
  );
}

function Loaded({ page, go, offline, panel, setPanel }: { page: SprayWallPage; go: (href: string) => void; offline: boolean; panel: Panel; setPanel: (p: Panel) => void }) {
  const userId = useMe().data?.id;
  const { wall, gym } = page;
  // One photo fetch for the page: the wall photo and the hold picker use this URL, and a problem opened offline finds it loaded.
  const photoUrl = usePhotoUrl(wall.photo?.id ?? null);
  // Staff's `Show these problems` on the hold use readout narrows the list below to one hold.
  const [holdRequest, setHoldRequest] = useState<{ hold: string; n: number } | null>(null);
  const showProblems = (hold: string) => setHoldRequest((r) => ({ hold, n: (r?.n ?? 0) + 1 }));
  // A panel opened from More sits at the top, which may be off screen in a long list: bring it up and put focus in it.
  const top = useRef<HTMLElement>(null);
  const shown = useRef(panel);
  useEffect(() => {
    if (shown.current === panel) return;
    shown.current = panel;
    if (!panel) return;
    const close = top.current?.querySelector<HTMLButtonElement>(panel === 'photo' ? '[data-wall-photo] button' : '[data-manage-wall] button');
    top.current?.scrollIntoView({ block: 'start' });
    close?.focus({ preventScroll: true });
  }, [panel]);
  const live = wall.status === 'published' && wall.photo ? wall.photo : null;

  // One tree for a draft and a published wall, so publishing doesn't remount the staff panel and lose what it just said.
  return (
    <article ref={top} data-spray-wall-page={wall.id} className="flex flex-col pb-6">
      {!live && (
        <p className="px-4 pt-3 pb-3 text-[15px] text-fg-muted">
          {angleLine(wall.angleDeg)} · {gym.name}
          {page.canEdit && wall.status === 'draft' ? ' · Draft' : ''}
        </p>
      )}
      {!live && offline && <p role="status" className="px-4 pb-2 text-[13px] text-fg-muted">{offlineCached}</p>}
      {!live ? (
        <Photo page={page} photoUrl={photoUrl} onShowProblems={showProblems} />
      ) : (
        panel === 'photo' && <WallPhotoPanel page={page} photoUrl={photoUrl} onClose={() => setPanel(null)} onShowProblems={showProblems} />
      )}
      {/* Always mounted: closing it must not cancel an upload that is running. */}
      {page.canEdit && (
        <div data-manage-wall hidden={live !== null && panel !== 'manage'} className={live ? 'border-b border-hair' : undefined}>
          {live && (
            <CloseRow onClose={() => setPanel(null)}>
              {angleLine(wall.angleDeg)} · {gym.name}
            </CloseRow>
          )}
          <FootPresets wallId={wall.id} />
          <StaffPhotoPanel page={page} go={go} onRetired={() => go('/')} />
        </div>
      )}
      {live && (
        <ProblemBrowser
          wall={wall}
          photo={live}
          url={photoUrl.url}
          go={go}
          userId={userId}
          holdRequest={holdRequest}
          action={
            <A href={`/spray/${encodeURIComponent(wall.id)}/new`} go={go} className={`vekt-cta flex-1 justify-center ${FOCUS_RING}`} data-set-problem="">
              {createClimb}
            </A>
          }
        />
      )}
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
  const [panel, setPanel] = useState<Panel | undefined>(undefined);
  const [menu, setMenu] = useState(false);
  const more = useRef<HTMLButtonElement>(null);
  // The sheet goes with the focus in it, so it is handed back to the button that opened it.
  const closeMenu = () => {
    setMenu(false);
    more.current?.focus();
  };
  // Staff with a draft wall or a new photo waiting see their tools without opening the menu. Set once, so publishing doesn't close them.
  if (panel === undefined && q.data) setPanel(q.data.canEdit && (q.data.draftPhoto || q.data.wall.status !== 'published' || !q.data.wall.photo) ? 'manage' : null);
  const rows = q.data ? wallMenu(q.data) : [];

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
  else if (q.data) body = <Loaded page={q.data} go={go} offline={offline} panel={panel ?? null} setPanel={setPanel} />;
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
    <Frame title={q.data?.wall.name ?? 'Spray wall'} back={back} action={ok && rows.length > 0 ? <MoreButton ref={more} onClick={() => setMenu(true)} /> : undefined}>
      <div className="absolute inset-0 flex flex-col overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-xl shrink-0 flex-col">{body}</div>
      </div>
      {menu && (
        <Sheet title={q.data?.wall.name ?? 'Spray wall'} onClose={closeMenu}>
          <MenuRows
            go={go}
            rows={rows.map((r) =>
              r.href
                ? r
                : {
                    ...r,
                    onSelect: () => {
                      // Back to ⋯ first; a panel that opens then takes the focus to its own Close.
                      closeMenu();
                      setPanel(r.key as Panel);
                    },
                  },
            )}
          />
        </Sheet>
      )}
    </Frame>
  );
}

export function SprayWallScreen() {
  const router = useRouter();
  const { wallId } = useParams({ from: '/spray/$wallId' });
  const go = (href: string) => void router.navigate({ href });
  return <SprayWallView key={wallId} wallId={wallId} go={go} back={<BackButton go={go} />} />;
}
