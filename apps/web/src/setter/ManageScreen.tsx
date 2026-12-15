// /setter/$gym/manage: Settings. The gym's setup and the printouts and exports, one tap from the menu, so the menu
// itself keeps Plastic's five sections. Admin-only rows are left out for setters.
import { Link, useParams } from '@tanstack/react-router';
import { RemixIcon } from '../design/remixIcons';
import { useSetterGym } from './api';
import { caption, rowLight, rows as groupRows } from './fields';
import { Note, SetterShell } from './SetterShell';

type Row = { to: string; label: string; admin?: boolean };

const GROUPS: { title: string; rows: Row[] }[] = [
  {
    title: 'Gym',
    rows: [
      { to: 'walls', label: 'Walls', admin: true },
      { to: 'colors', label: 'Colours' },
      { to: 'tags', label: 'Tags' },
      { to: 'targets', label: 'Targets' },
      { to: 'settings', label: 'Gym settings', admin: true },
      { to: 'climber-view', label: 'What climbers see', admin: true },
      { to: 'gym-menu', label: 'Gym info menu', admin: true },
      { to: 'contacts', label: 'Contacts', admin: true },
    ],
  },
  { title: 'Crew', rows: [{ to: 'users', label: 'Users', admin: true }, { to: 'tasks', label: 'Tasks' }] },
  { title: 'Printouts and data', rows: [{ to: 'assignment', label: 'Sets by day' }, { to: 'cards', label: 'Cards' }, { to: 'export', label: 'Export' }, { to: 'auto-reports', label: 'Automated reports', admin: true }] },
];

export function ManageScreen() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const gym = useSetterGym(slug);
  const title = 'Settings';
  if (gym.isPending) return <SetterShell title={title}><Note>Loading…</Note></SetterShell>;
  if (!gym.data) return <SetterShell title={title}><Note>You don’t have access to this gym, or it doesn’t exist.</Note></SetterShell>;
  const g = gym.data;
  const admin = g.role === 'admin';
  return (
    <SetterShell gym={{ slug: g.slug, name: g.name, role: g.role }} title={title}>
      <div className="mx-auto max-w-2xl px-4 py-4 lg:px-8">
        {GROUPS.map((group) => {
          const rows = group.rows.filter((r) => admin || !r.admin);
          if (rows.length === 0) return null;
          return (
            <section key={group.title} className="mb-6">
              <h2 className={`px-1 pb-2 ${caption}`}>{group.title}</h2>
              <ul className={groupRows}>
                {rows.map((r) => (
                  <li key={r.to}>
                    <Link to={`/setter/${slug}/${r.to}`} {...rowLight} className="vekt-glass-row flex min-h-[50px] items-center justify-between gap-3 px-4 text-[16px]">
                      {r.label}
                      <RemixIcon name="arrowRightS" className="size-5 text-[#6F6E76]" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </SetterShell>
  );
}
