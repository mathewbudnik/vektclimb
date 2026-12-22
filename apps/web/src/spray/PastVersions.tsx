// A wall's past versions (/spray/$wallId/past): each photo the wall has had, with its dates and how many problems climbers can see on it.
// Reset keeps every problem on the photo it was set on, so each old photo opens its problems. Game-free. `PastVersionsView` is router-free.
import { useParams, useRouter } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { SprayFrame, sprayTextButton, sprayTitleWeight, useSprayGlass } from './glass';
import { GLASS_GROUP, LinkRow } from './glassRows';
import { TEXT_BUTTON } from '../lists/styles';
import { useMe } from '../session';
import { signedOut } from './api';
import { FOCUS_RING } from './chipStyle';
import { pastEmpty, pastRow, pastRowParts, pastTitle } from './resetCopy';
import { SprayBack } from './SprayBack';
import { usePhotoHistory } from './useReset';
import { useSprayWall } from './useSpray';

/** A same-tab link that goes through the router on a plain click. */
export function PastLink({ href, go, className, children }: { href: string; go: (href: string) => void; className: string; children: ReactNode }) {
  return (
    <a
      href={href}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        go(href);
      }}
      className={className}
    >
      {children}
    </a>
  );
}

export const PastQuiet = ({ children }: { children: ReactNode }) => <div className="flex flex-col items-start gap-3 px-4 py-6">{children}</div>;

const ROW = `vekt-press flex min-h-11 w-full items-center px-4 py-2 text-[15px] ${FOCUS_RING}`;

export function PastVersionsView({ wallId, go, back }: { wallId: string; go: (href: string) => void; back?: ReactNode }) {
  const me = useMe();
  const user = me.data ?? undefined;
  const ok = user?.profileComplete === true;
  const q = usePhotoHistory(wallId, ok);
  const wall = useSprayWall(wallId, ok).data;
  const offline = (typeof navigator !== 'undefined' && navigator.onLine === false) || q.error instanceof TypeError;
  const glass = useSprayGlass();
  const wallHref = `/spray/${encodeURIComponent(wallId)}`;

  let body: ReactNode;
  if ((!me.isPending && !me.isError && !ok) || signedOut(q.error))
    body = (
      <PastQuiet>
        <p className="text-[17px] leading-[1.4]">Sign in to see this spray wall.</p>
        <PastLink href="/onboarding" go={go} className={sprayTextButton('vekt-cta text-[15px]')}>{user ? 'Finish profile' : 'Sign in'}</PastLink>
      </PastQuiet>
    );
  else if (q.data) {
    const rows = q.data.photos;
    body = (
      <div className="flex flex-col pb-6">
        {/* Map-first, the frame's title already says it. */}
        <h2 className={glass ? 'sr-only' : `px-4 pt-3 text-[22px] leading-tight ${sprayTitleWeight()}`}>{pastTitle}</h2>
        {wall && <p className="px-4 pb-2 text-[15px] text-fg-muted">{wall.wall.name} · {wall.wall.angleDeg}°</p>}
        <ul aria-label="Photo versions" className={glass ? `${GLASS_GROUP} mt-3` : 'flex flex-col divide-y divide-hair border-y border-hair'}>
          {rows.map((r) => (
            <li key={r.id}>
              {glass ? (
                // Map-first: the kit's row, as a link.
                <LinkRow href={r.current ? wallHref : `${wallHref}/past/${encodeURIComponent(r.id)}`} go={go} {...pastRowParts(r)} />
              ) : (
                <PastLink href={r.current ? wallHref : `${wallHref}/past/${encodeURIComponent(r.id)}`} go={go} className={ROW}>{pastRow(r)}</PastLink>
              )}
            </li>
          ))}
        </ul>
        {rows.every((r) => r.current) && <p className="px-4 pt-3 text-[15px] text-fg-muted">{pastEmpty}</p>}
      </div>
    );
  } else if (q.data === null)
    body = (
      <PastQuiet>
        <p data-spray-missing className="text-[17px] leading-[1.4]">This spray wall isn't available.</p>
        <PastLink href="/" go={go} className={sprayTextButton(TEXT_BUTTON)}>Back to the map</PastLink>
      </PastQuiet>
    );
  else if (offline)
    body = (
      <PastQuiet>
        <p role="status" className="text-[17px] leading-[1.4]">You're offline. Past versions need a connection.</p>
        <button type="button" onClick={() => void q.refetch()} className={sprayTextButton(TEXT_BUTTON)}>Try again</button>
      </PastQuiet>
    );
  else if (me.isPending || q.isPending) body = <PastQuiet><p className="text-[15px] text-fg-muted" aria-busy="true">Loading past versions</p></PastQuiet>;
  else
    body = (
      <PastQuiet>
        <p role="alert" className="text-[17px] font-semibold">Couldn't load past versions.</p>
        <button type="button" onClick={() => void q.refetch()} className={sprayTextButton(TEXT_BUTTON)}>Try again</button>
      </PastQuiet>
    );

  return (
    <SprayFrame name="past" title={pastTitle} back={back}>
      <div className="absolute inset-0 flex flex-col overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-xl shrink-0 flex-col">{body}</div>
      </div>
    </SprayFrame>
  );
}

export function PastVersionsScreen() {
  const router = useRouter();
  const { wallId } = useParams({ from: '/spray/$wallId/past' });
  const go = (href: string) => void router.navigate({ href });
  return <PastVersionsView wallId={wallId} go={go} back={<SprayBack go={go} fallback={`/spray/${encodeURIComponent(wallId)}`} />} />;
}
