// One spray wall (/spray/$wallId): its climbs, a Create new climb button, and under ⋯ the wall photo, past versions and, for the gym's
// staff, the hold editor and the panel to add and publish a photo. A draft wall or one with no photo shows those tools on the page.
// Game-free. `SprayWallView` is router-free (tests render it).
import { useParams, useRouter } from '@tanstack/react-router';
import type { SprayWallPage } from '@vekt/shared';
import { AnimatePresence } from 'motion/react';
import { useState, type ReactNode, useEffect, useLayoutEffect, useRef } from 'react';
import { GlassMenu, boxOf } from '../design/GlassMenu';
import type { RemixName } from '../design/remixIcons';
import { GlassSheet } from '../design/sheetKit';
import { DETENT_FRACTION, type Detent } from '../design/sheetDetents';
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
import { GLASS_TAP, GlassIconButton, GlassLayer, SprayFrame, sprayTextButton, useSprayGlass } from './glass';
import { PhotoViewer } from './PhotoViewer';
import { ProblemBrowser } from './ProblemBrowser';
import { StaffPhotoPanel } from './StaffPhotoPanel';
import { useSprayDone } from './SprayBack';
import { MenuRows, MoreButton, type MenuRow } from './OverflowMenu';
import { navigateOptions } from './problemNav';
import { usePhotoUrl } from './usePhotoUrl';
import { rememberSpot, spotOf } from './browseSession';
import { useSprayWall } from './useSpray';
import './glassSheet.css';

/** Where an element's bottom edge is on the screen, kept up to date as it or the window changes size. 0 before it is laid out. */
function useBottom(el: HTMLElement | null): number {
  const [bottom, setBottom] = useState(0);
  useLayoutEffect(() => {
    if (!el) return;
    const read = () => setBottom(Math.ceil(el.getBoundingClientRect().bottom));
    read();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(read);
    ro?.observe(el, { box: 'border-box' }); // the status bar's room is padding: the content box never changes
    window.addEventListener('resize', read);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', read);
    };
  }, [el]);
  return bottom;
}

/** The gap kept between the glass controls over the photo and the sheet's top edge at the full stop. */
const UNDER_CONTROLS = 8;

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
/** `replace` swaps this entry out, so a deleted or retired page isn't left one Back away. */
type Go = (href: string, opts?: { replace?: boolean }) => void;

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
        <button type="button" onClick={retry} className={sprayTextButton(TEXT_BUTTON)}>Try again</button>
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
/** The wall menu's icons in the map-first glass menu. */
const MENU_ICON: Record<string, RemixName> = { holds: 'edit', photo: 'image', manage: 'settings', past: 'history' };

const CloseRow = ({ children, onClose }: { children: ReactNode; onClose: () => void }) => (
  <div className="flex items-center justify-between gap-3 px-4">
    <p className="min-w-0 text-[15px] text-fg-muted">{children}</p>
    <button type="button" onClick={onClose} className={sprayTextButton(TEXT_BUTTON)}>Close</button>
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

/**
 * Map-first, a published wall with a photo: the photo fills the screen above the sheet, with glass back, Filter, create and
 * ⋯ over it, and the climbs in a glass sheet (design/sheetKit.tsx). The photo refits as the sheet moves between its stops.
 */
function GlassWall({
  page,
  photoUrl: { url, failed, retry },
  go,
  back,
  more,
  detent,
  setDetent,
  sheet,
}: {
  page: SprayWallPage;
  photoUrl: PhotoUrl;
  go: Go;
  back: ReactNode;
  more: ReactNode;
  detent: Detent;
  setDetent: (d: Detent) => void;
  sheet: (filterSlot: HTMLElement | null) => ReactNode;
}) {
  const { wall, gym } = page;
  const photo = wall.photo!;
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const vh = typeof window === 'undefined' ? 844 : window.innerHeight;
  // At the full stop the sheet's top would slide under back, Filter, add and ⋯ (a phone's status bar pushes them down):
  // the sheet stops just under them instead (glassSheet.css reads --spray-drop), so they stay in reach. The list ends
  // that much higher, so nothing at its foot goes below the screen.
  const [controls, setControls] = useState<HTMLDivElement | null>(null);
  const under = useBottom(controls);
  const drop = detent === 'full' && under > 0 ? Math.max(0, under + UNDER_CONTROLS - Math.round(vh * (1 - DETENT_FRACTION.full))) : 0;
  return (
    <div className="contents" style={{ '--spray-drop': `${drop}px` } as React.CSSProperties}>
      {/* At the full stop the sheet covers the photo: it keeps its half-stop size underneath, so its zoom controls do not pile up under Filter, add and ⋯. */}
      <div data-wall-backdrop className="absolute inset-x-0 top-0 motion-safe:transition-[height] motion-safe:duration-300 lg:bottom-0 lg:left-[432px] lg:h-auto!" style={{ height: Math.round(vh * (1 - DETENT_FRACTION[detent === 'full' ? 'half' : detent])) }}>
        {url ? (
          <PhotoViewer photo={photo} url={url} alt={`Photo of ${wall.name}, the ${wall.angleDeg}° spray wall at ${gym.name}`} mode="view" touch="none" className="size-full" />
        ) : failed ? (
          <Quiet>
            <p role="alert" className="text-[17px] font-semibold">Couldn't load the photo.</p>
            <button type="button" onClick={retry} className={GLASS_TAP}>Try again</button>
          </Quiet>
        ) : (
          <div className="grid size-full place-items-center text-[15px] text-fg-muted" aria-busy="true">Loading the photo</div>
        )}
      </div>
      <div ref={setControls} data-wall-controls data-glass-layer className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between px-4 pt-[max(14px,env(safe-area-inset-top))]">
        <div className="pointer-events-auto">{back}</div>
        <div className="pointer-events-auto flex items-center gap-2">
          <div ref={setSlot} className="flex" />
          <GlassIconButton icon="add" label={createClimb} onClick={() => go(`/spray/${encodeURIComponent(wall.id)}/new`)} data-set-problem="" />
          {more}
        </div>
      </div>
      <AnimatePresence>
        <GlassSheet
          name="spray-wall"
          detent={detent}
          setDetent={setDetent}
          onClose={() => setDetent('small')}
          header={
            <div className="px-5 pt-3 pb-2">
              <h1 className="type-title truncate">{wall.name}</h1>
              <p className="mt-1 text-[15px] text-fg-muted">
                {angleLine(wall.angleDeg)} · {gym.name}
              </p>
            </div>
          }
        >
          {sheet(slot)}
          {drop > 0 && <div aria-hidden="true" style={{ height: drop }} />}
        </GlassSheet>
      </AnimatePresence>
    </div>
  );
}

function Loaded({ page, go, offline, panel, setPanel, glass }: { page: SprayWallPage; go: Go; offline: boolean; panel: Panel; setPanel: (p: Panel) => void; glass?: { back: ReactNode; more: ReactNode } }) {
  const userId = useMe().data?.id;
  const { wall, gym } = page;
  const leaveTo = useSprayDone(go);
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
  const [detent, setDetent] = useState<Detent>(() => spotOf(wall.id)?.detent ?? 'half');
  // Going back from a problem finds the sheet as it was left: its height, and its list scrolled to where it was (the
  // list's loaded pages are still cached, so they are drawn by now).
  const left = useRef({ detent, top: 0 });
  left.current.detent = detent;
  useLayoutEffect(() => {
    const scroller = top.current?.closest<HTMLElement>('[data-sheet-body]');
    if (!scroller) return;
    const at = spotOf(wall.id)?.top ?? 0;
    if (at > 0) scroller.scrollTop = at;
    left.current.top = scroller.scrollTop;
    const onScroll = () => void (left.current.top = scroller.scrollTop);
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      scroller.removeEventListener('scroll', onScroll);
      rememberSpot(wall.id, { ...left.current });
    };
  }, [wall.id]);
  // Map-first, the photo is already the page: for a climber, Wall photo lowers the sheet to show more of it.
  const photoInSheet = !glass || page.canEdit;
  useEffect(() => {
    if (photoInSheet || panel !== 'photo') return;
    setPanel(null);
    setDetent('small');
  }, [photoInSheet, panel, setPanel]);

  if (glass && live)
    return (
      <GlassWall
        page={page}
        photoUrl={photoUrl}
        go={go}
        back={glass.back}
        more={glass.more}
        detent={detent}
        setDetent={setDetent}
        sheet={(slot) => (
          <article ref={top} data-spray-wall-page={wall.id} className="flex flex-col pb-6">
            {panel === 'photo' && <WallPhotoPanel page={page} photoUrl={photoUrl} onClose={() => setPanel(null)} onShowProblems={showProblems} />}
            {page.canEdit && (
              <div data-manage-wall hidden={panel !== 'manage'}>
                <CloseRow onClose={() => setPanel(null)}>
                  {angleLine(wall.angleDeg)} · {gym.name}
                </CloseRow>
                <FootPresets wallId={wall.id} />
                <StaffPhotoPanel page={page} go={go} onRetired={() => leaveTo('/')} />
              </div>
            )}
            <ProblemBrowser wall={wall} photo={live} url={photoUrl.url} go={go} userId={userId} holdRequest={holdRequest} filterSlot={slot} />
          </article>
        )}
      />
    );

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
          <StaffPhotoPanel page={page} go={go} onRetired={() => leaveTo('/')} />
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
export function SprayWallView({ wallId, go, back }: { wallId: string; go: Go; back?: ReactNode }) {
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
  const glass = useSprayGlass();
  const tb = glass ? GLASS_TAP : TEXT_BUTTON;
  const moreButton = ok && rows.length > 0 ? <MoreButton ref={more} onClick={() => setMenu(true)} /> : undefined;

  let body: ReactNode;
  let shownLoaded = false;
  if ((!me.isPending && !me.isError && !ok) || signedOut(q.error))
    body = (
      <Quiet>
        <p className="text-[17px] leading-[1.4]">Sign in to see this spray wall.</p>
        <A href="/onboarding" go={go} className={glass ? GLASS_TAP : 'vekt-cta text-[15px]'}>{user ? 'Finish profile' : 'Sign in'}</A>
      </Quiet>
    );
  else if (offline && !q.data)
    body = (
      <Quiet>
        <p role="status" className="text-[17px] leading-[1.4]">You're offline. The spray wall needs a connection.</p>
        <button type="button" onClick={() => void q.refetch()} className={tb}>Try again</button>
      </Quiet>
    );
  else if (q.data) {
    shownLoaded = true;
    body = <Loaded page={q.data} go={go} offline={offline} panel={panel ?? null} setPanel={setPanel} glass={glass ? { back, more: moreButton } : undefined} />;
  }
  else if (q.data === null)
    body = (
      <Quiet>
        <p data-spray-missing className="text-[17px] leading-[1.4]">This spray wall isn't available.</p>
        <A href="/" go={go} className={tb}>Back to the map</A>
      </Quiet>
    );
  else if (me.isPending || q.isPending)
    body = <Quiet><p className="text-[15px] text-fg-muted" aria-busy="true">Loading the spray wall</p></Quiet>;
  else
    body = (
      <Quiet>
        <p role="alert" className="text-[17px] font-semibold">Couldn't load the spray wall.</p>
        <button type="button" onClick={() => void q.refetch()} className={tb}>Try again</button>
      </Quiet>
    );

  // Map-first: the kit's glass menu, grown out of ⋯ (design/GlassMenu.tsx). Off: the old sheet.
  const glassMenu = menu && glass && more.current && (
    <GlassMenu
      from={boxOf(more.current)}
      label={q.data?.wall.name ?? 'Spray wall'}
      align="right"
      groups={[rows.map((r) => ({ id: r.key, label: r.label, icon: MENU_ICON[r.key] }))]}
      dataAttr={{ 'data-wall-menu': '' }}
      onClose={closeMenu}
      onPick={(id) => {
        const r = rows.find((x) => x.key === id);
        closeMenu();
        if (!r) return;
        if (r.href) go(r.href);
        else setPanel(r.key as Panel);
      }}
    />
  );
  // AnimatePresence lets the glass menu shrink back into ⋯ when it closes.
  const menuSheet = glass ? <AnimatePresence>{glassMenu}</AnimatePresence> : (menu && (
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
  ));
  // Map-first, a published wall with a photo is the photo and a sheet (GlassWall), on the glass layer with no header.
  if (glass && shownLoaded && q.data?.wall.status === 'published' && q.data.wall.photo)
    return (
      <GlassLayer name="wall">
        {body}
        {menuSheet}
      </GlassLayer>
    );

  return (
    <SprayFrame name="wall" title={q.data?.wall.name ?? 'Spray wall'} back={back} action={moreButton}>
      <div className="absolute inset-0 flex flex-col overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-xl shrink-0 flex-col">{body}</div>
      </div>
      {menuSheet}
    </SprayFrame>
  );
}

export function SprayWallScreen() {
  const router = useRouter();
  const { wallId } = useParams({ from: '/spray/$wallId' });
  const go: Go = (href, opts) => void router.navigate(navigateOptions(href, opts));
  return <SprayWallView key={wallId} wallId={wallId} go={go} back={<BackButton go={go} />} />;
}
