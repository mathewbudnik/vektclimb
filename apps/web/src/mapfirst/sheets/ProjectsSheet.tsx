// Projects as a glass sheet over the map (map-first, 2026-12-14): your projects grouped by gym and wall, the sent ones,
// and your lists folded in as a second section. A list pushes inside this sheet (no page, no tab bar); a climb opens
// at /climb/$id, which the shell shows as the climb sheet. `list` opens straight onto one list (a /lists/$id link).
// Chrome and rows are the kit's (design/sheetKit.tsx), from the halftone-map mock-up (lab/halftone-map/R7.tsx).
import { useNavigate } from '@tanstack/react-router';
import { isGymSlug } from '@vekt/shared';
import { useState } from 'react';
import { GlassSheet, SheetHeadButton, type Detent } from '../../design/sheetKit';
import { ACCENT, PushIn, Quiet, Retry, SmallTile, TuckLine, useEscape, useSheetScroll } from '../../feed/glass/parts';
import { useGym } from '../../gym/GymContext';
import { ListBody, ListHead, type ListMode } from '../../lists/glass/ListView';
import { ProjectsBody } from '../../projects/glass/ProjectsBody';
import { useMe } from '../../session';

/** /projects, /lists and /lists/$id with the switch on, until the shell's router opens the sheet itself: closing goes to the map. */
export function ProjectsSheetPage({ list }: { list?: string }) {
  const navigate = useNavigate();
  return <ProjectsSheet list={list} onClose={() => void navigate({ to: '/' })} />;
}

export function ProjectsSheet({ onClose, list: startList }: { onClose: () => void; list?: string }) {
  const navigate = useNavigate();
  const me = useMe();
  const user = me.data ?? null;
  const { slug, setGym } = useGym();
  const [detent, setDetent] = useState<Detent>('full');
  // The list pushed inside the sheet; null shows Projects.
  const [list, setList] = useState<string | null>(startList ?? null);
  const [pushed, setPushed] = useState(false);
  const [mode, setMode] = useState<ListMode>('idle');
  const { anchor, tucked } = useSheetScroll(list);
  const openList = (id: string) => {
    setPushed(true);
    setMode('idle');
    setList(id);
  };
  const back = () => {
    setPushed(true);
    setMode('idle');
    setList(null);
  };
  useEscape(() => (list ? (mode !== 'idle' ? setMode('idle') : back()) : onClose()));
  // A climb on another gym's wall: the map switches to that gym first, then the climb opens there.
  const openClimb = (climbId: string, gym: string) => {
    if (isGymSlug(gym) && gym !== slug) setGym(gym);
    void navigate({ to: '/climb/$id', params: { id: climbId } });
  };

  const header = list ? (
    <ListHead id={list} mode={mode} setMode={setMode} onBack={back} onClose={onClose} />
  ) : (
    <div className="flex items-start gap-3 px-5 pt-3 pb-1">
      <div className="min-w-0 flex-1">
        <h2 className="type-title">Projects</h2>
        <TuckLine tucked={tucked}>Only you see your projects</TuckLine>
      </div>
      <div className="flex gap-2 pt-1">
        <SheetHeadButton name="projects-close" icon="close" label="Close" onTap={onClose} />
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
          <SmallTile name="projects-signin" icon={user ? 'edit' : 'you'} onTap={() => void navigate({ to: '/onboarding' })}>
            {user ? 'Finish profile' : 'Sign in'}
          </SmallTile>
        </div>
      </div>
    );
  else if (list)
    body = (
      <PushIn key={list} dir={1} skip={!pushed}>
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
      <div ref={anchor} data-projects-sheet={list ? 'list' : 'projects'}>
        {body}
      </div>
    </GlassSheet>
  );
}
