// Projects as a glass sheet over the map (map-first, 2026-12-14): your projects grouped by gym and wall, the sent ones,
// and your lists folded in as a second section. A list pushes inside this sheet (no page, no tab bar), and a reader's
// Report this list pushes from it; a climb opens at /climb/$id, which the shell shows as the climb sheet. `list` opens
// straight onto one list (a /lists/$id link).
// Chrome and rows are the kit's (design/sheetKit.tsx), from the halftone-map mock-up (lab/halftone-map/R7.tsx).
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate, useRouter } from '@tanstack/react-router';
import { isGymSlug } from '@vekt/shared';
import { useState } from 'react';
import { GlassSheet, SheetHeadButton, type Detent } from '../../design/sheetKit';
import { ACCENT, PushedHead, PushIn, Quiet, Retry, SmallTile, TuckLine, useEscape, useSheetScroll } from '../../feed/glass/parts';
import { SafetyBody, safetyHead, type Safety } from '../../feed/glass/SafetyPage';
import { useGym } from '../../gym/GymContext';
import { listKey } from '../../lists/api';
import { ListBody, ListHead, type ListMode } from '../../lists/glass/ListView';
import { ProjectsBody } from '../../projects/glass/ProjectsBody';
import { onboardingHref } from '../../screens/Onboarding';
import { useMe } from '../../session';
import { keptPages, useBackLayers } from '../../map/backLayers';

/** /projects, /lists and /lists/$id with the switch on, until the shell's router opens the sheet itself: closing goes to the map. */
export function ProjectsSheetPage({ list }: { list?: string }) {
  const navigate = useNavigate();
  return <ProjectsSheet list={list} onClose={() => void navigate({ to: '/' })} />;
}

export function ProjectsSheet({ onClose, list: startList }: { onClose: () => void; list?: string }) {
  const navigate = useNavigate();
  const router = useRouter();
  const qc = useQueryClient();
  const me = useMe();
  const user = me.data ?? null;
  const { slug, setGym } = useGym();
  const [detent, setDetent] = useState<Detent>('full');
  // The list pushed inside the sheet (null shows Projects), and a report pushed from it. Opened again on one of their
  // history entries (Back from a climb opened off the list), the sheet opens on them.
  const [kept] = useState(() => keptPages<string | Safety>(router.history.location.state, router.history.location.pathname));
  const [list, setList] = useState<string | null>(() => (kept ? ((kept[0] as string | undefined) ?? null) : (startList ?? null)));
  const [safety, setSafety] = useState<Safety | null>(() => (kept?.[1] as Safety | undefined) ?? null);
  const [pushed, setPushed] = useState(false);
  const [dir, setDir] = useState<1 | -1>(1);
  const [mode, setMode] = useState<ListMode>('idle');
  const { anchor, tucked } = useSheetScroll(list ? (safety ? `${list}/safety` : list) : '');
  const openList = (id: string) => {
    setPushed(true);
    setDir(1);
    setMode('idle');
    setList(id);
  };
  /** Back over the top `n` pages: the report, then the list. */
  const backBy = (n: number) => {
    setPushed(true);
    setDir(-1);
    setMode('idle');
    if (safety) setSafety(null);
    if (!safety || n > 1) setList(null);
  };
  const back = () => backBy(1);
  // The list and the report each have their own history entry: the phone's or browser's Back goes one page back, then
  // closes the sheet. A list the address opened (/lists/$id) is the sheet's first page: its entry is the address's.
  const pages = list ? (safety ? [list, safety] : [list]) : [];
  useBackLayers(pages.length, backBy, pages, startList ? 1 : 0);
  const reportList = (name: string) => {
    if (!list) return;
    setDir(1);
    setSafety({ kind: 'list', id: list, name, step: 'report' });
  };
  useEscape(() => (list ? (!safety && mode !== 'idle' ? setMode('idle') : back()) : onClose()));
  // A climb on another gym's wall: the map switches to that gym first, then the climb opens there.
  const openClimb = (climbId: string, gym: string) => {
    if (isGymSlug(gym) && gym !== slug) setGym(gym);
    void navigate({ to: '/climb/$id', params: { id: climbId } });
  };

  const header =
    list && safety ? (
      <PushedHead {...safetyHead(safety)} backLabel="Back to the list" onBack={back} onClose={onClose} />
    ) : list ? (
      <ListHead id={list} mode={mode} setMode={setMode} onBack={back} onClose={onClose} onReport={reportList} />
    ) : (
      <div className="flex items-center gap-3 px-5 pt-3 pb-1">
        <div className="min-w-0 flex-1">
          <h2 className="type-title">Projects</h2>
          <TuckLine tucked={tucked}>Only you see your projects</TuckLine>
        </div>
        <div className="flex gap-2">
          <SheetHeadButton name="close" icon="close" label="Close" onTap={onClose} />
        </div>
      </div>
    );

  let body;
  if (me.isPending) body = <Quiet busy>Loading your projects</Quiet>;
  else if (me.isError) body = <Retry text="Your projects didn't load." onRetry={() => void me.refetch()} />;
  else if (!user || !user.profileComplete)
    body = (
      <div data-projects-signed-out className="flex flex-col items-start">
        <Quiet>{user ? 'Finish your profile to keep projects and lists.' : 'Sign in to keep projects and lists.'}</Quiet>
        <div className="px-5 pt-4">
          <SmallTile name="projects-signin" icon={user ? 'edit' : 'you'} onTap={() => void navigate({ href: onboardingHref(`${router.state.location.pathname}${router.state.location.searchStr}`) })}>
            {user ? 'Finish profile' : 'Sign in'}
          </SmallTile>
        </div>
      </div>
    );
  else if (list && safety)
    body = (
      <PushIn key="safety" dir={1}>
        {/* A report hides the list from you: it reloads when you go back to it. */}
        <SafetyBody safety={safety} onStep={setSafety} onSent={() => void qc.invalidateQueries({ queryKey: listKey(list) })} onBack={back} />
      </PushIn>
    );
  else if (list)
    body = (
      <PushIn key={list} dir={dir} skip={!pushed}>
        <ListBody id={list} mode={mode} setMode={setMode} onClimb={openClimb} onDeleted={back} />
      </PushIn>
    );
  else
    body = (
      <PushIn key="projects" dir={-1} skip={!pushed}>
        <ProjectsBody current={slug} onClimb={openClimb} onList={openList} />
      </PushIn>
    );

  return (
    <GlassSheet name="projects" detent={detent} setDetent={setDetent} onClose={onClose} header={header} accent={ACCENT}>
      <div ref={anchor} data-projects-sheet={list ? (safety ? 'safety' : 'list') : 'projects'}>
        {body}
      </div>
    </GlassSheet>
  );
}
