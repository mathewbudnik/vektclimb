// The Projects sheet's first view (map-first, 2026-12-14), from GET /api/me/projects and GET /api/me/lists. The mock-up
// You sheet's numbers row (lab/halftone-map/R7.tsx), the open projects grouped by gym and wall (a dot in each wall's
// zone colour, as on the map), the sent ones, then Lists as a second section: one row per list, which pushes the list
// inside the sheet, and New list. Every climb row opens its climb.
import { accentFor, gymInfo, type GymSlug, type ProjectRow } from '@vekt/shared';
import { useState, type ReactNode } from 'react';
import { haptic } from '../../design/haptics';
import { RemixIcon } from '../../design/remixIcons';
import { rowLight, SheetRow, SheetRows } from '../../design/sheetKit';
import { wallAccentOf } from '../../design/wallAccent';
import { Caption, ClimbRow, colourName, Quiet, Retry, ROW } from '../../feed/glass/parts';
import { errorLine, listVisibility } from '../../lists/copy';
import { NameField } from '../../lists/glass/ListView';
import { useListActions, useMyLists } from '../../lists/useLists';
import { triesText } from '../copy';
import { groupProjects, sentTry, shortDate } from '../groupProjects';
import { useProjects } from '../useProjects';

/** The mock-up You sheet's three big numbers. */
function Numbers({ items }: { items: [string, number][] }) {
  return (
    <div data-projects-numbers className="mt-5 grid grid-cols-3 px-5">
      {items.map(([k, n]) => (
        <div key={k}>
          <div className="type-number">{n}</div>
          <div className="mt-1.5 text-[13px] text-[#9A99A2]">{k}</div>
        </div>
      ))}
    </div>
  );
}

function WallCaption({ gym, wall, first }: { gym: GymSlug; wall: string; first: boolean }) {
  const family = wallAccentOf(gym, wall);
  return (
    <Caption first={first}>
      {family && <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ background: accentFor(family, 'medium') }} />}
      {wall}
    </Caption>
  );
}

function ProjectLine({ row, sub, value, onClimb }: { row: ProjectRow; sub: string | null; value: string | null; onClimb: (climbId: string, gym: GymSlug) => void }) {
  const title = colourName(row.holdColor) ?? row.hold;
  return (
    <ClimbRow
      grade={row.grade}
      colour={row.holdColor}
      title={title}
      sub={sub}
      value={value ?? undefined}
      label={`Open the ${row.grade} ${title.toLowerCase()} on ${row.wall}`}
      onTap={() => onClimb(row.climbId, row.gym)}
      dataAttr={{ 'data-project': row.climbId }}
    />
  );
}

function Section({ title, children, dataAttr }: { title: string; children: ReactNode; dataAttr?: Record<`data-${string}`, string> }) {
  return (
    <section {...dataAttr} aria-label={title}>
      <h2 className="px-5 pt-7 text-[17px] font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Lists({ onList }: { onList: (id: string) => void }) {
  const q = useMyLists(undefined, true);
  const actions = useListActions();
  const [making, setMaking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function create(name: string) {
    setBusy(true);
    setError('');
    try {
      const made = await actions.create({ name, public: false });
      haptic('commit');
      setMaking(false);
      onList(made.id);
    } catch (e) {
      setError(errorLine(e)); // the name stays in the box
    } finally {
      setBusy(false);
    }
  }

  let body: ReactNode;
  if (q.isPending) body = <Quiet busy>Loading your lists</Quiet>;
  else if (q.isError) body = <Retry text="Your lists didn't load." onRetry={() => void q.refetch()} />;
  else
    body = (
      <>
        {q.data.lists.length === 0 && !making && <Quiet dataAttr={{ 'data-lists-empty': '' }}>No lists yet. Make one here, or add a climb to a list from the climb.</Quiet>}
        {making && <NameField label="List name" initial="" action="Create" busy={busy} error={error} onSubmit={(name) => void create(name)} onCancel={() => (setMaking(false), setError(''))} />}
        <SheetRows>
          {q.data.lists.map((l) => (
            <SheetRow key={l.id} title={l.name} sub={listVisibility(l.count, l.public)} onTap={() => onList(l.id)} data={`list-${l.id}`} />
          ))}
          {!making && (
            <button type="button" data-new-list onClick={() => setMaking(true)} {...rowLight} className={`${ROW} h-[50px]`}>
              <RemixIcon name="add" className="size-5 shrink-0" />
              <span className="text-[16px]">New list</span>
            </button>
          )}
        </SheetRows>
      </>
    );
  return (
    <Section title="Lists" dataAttr={{ 'data-projects-lists': '' }}>
      {body}
    </Section>
  );
}

/** Projects, then Lists. `current` is the gym on the map: its projects come first. */
export function ProjectsBody({ current, onClimb, onList }: { current: GymSlug | null; onClimb: (climbId: string, gym: GymSlug) => void; onList: (id: string) => void }) {
  const projects = useProjects(true);
  if (projects.isPending) return <Quiet busy>Loading your projects</Quiet>;
  if (projects.isError) return <Retry text="Your projects didn't load." onRetry={() => void projects.refetch()} />;
  const data = projects.data;
  const gyms = groupProjects(data.open, current);
  const none = data.open.length === 0 && data.sent.length === 0;

  return (
    <div data-projects>
      {none ? (
        <Quiet dataAttr={{ 'data-projects-empty': '' }}>No projects yet. Tap a climb on the map, then Project. It stays here until you send it or its set comes down.</Quiet>
      ) : (
        <>
          <Numbers
            items={[
              ['Open', data.open.length],
              ['Sent', data.sent.length],
              ['Tries', data.tries],
            ]}
          />
          {data.open.length > 0 && (
            <Section title="Open" dataAttr={{ 'data-projects-open': '' }}>
              {gyms.map((g) => (
                <div key={g.gym} data-projects-gym={g.gym}>
                  {gyms.length > 1 && <p className="px-5 pt-4 text-[15px] font-semibold text-[#C9C8CE]">{gymInfo(g.gym).name}</p>}
                  {g.walls.map((w, i) => (
                    <div key={w.wallId} data-projects-wall={w.wallId}>
                      <WallCaption gym={g.gym} wall={w.wall} first={i === 0} />
                      <SheetRows>
                        {w.rows.map((r) => (
                          <ProjectLine key={r.climbId} row={r} sub={r.setStartedAt ? `Set ${shortDate(r.setStartedAt)}` : null} value={triesText(r.tries)} onClimb={onClimb} />
                        ))}
                      </SheetRows>
                    </div>
                  ))}
                </div>
              ))}
            </Section>
          )}
          {data.sent.length > 0 && (
            <Section title="Sent" dataAttr={{ 'data-projects-sent': '' }}>
              <SheetRows>
                {data.sent.map((r) => (
                  <ProjectLine key={r.climbId} row={r} sub={r.sentAt ? `${r.wall} · ${shortDate(r.sentAt)}` : r.wall} value={sentTry(r.sentOnTry)} onClimb={onClimb} />
                ))}
              </SheetRows>
            </Section>
          )}
          <p className="px-5 pt-3 text-[13px] leading-[1.4] text-[#8E8D95]">A project leaves this list when its set comes down.</p>
        </>
      )}
      <Lists onList={onList} />
    </div>
  );
}
