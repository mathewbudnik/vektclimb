// /setter/$gym/manage: Settings. The gym's setup and the printouts and exports, one tap from the menu, so the menu
// itself keeps Plastic's five sections. Admin-only rows are left out for setters.
import { Link, useParams } from '@tanstack/react-router';
import { useSetterGym } from './api';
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
              <h2 className="pb-2 text-[13px] font-semibold text-fg-muted">{group.title}</h2>
              <ul className="divide-y divide-hair rounded-xl border border-hair">
                {rows.map((r) => (
                  <li key={r.to}>
                    <Link to={`/setter/${slug}/${r.to}`} className="flex min-h-12 items-center justify-between px-4 text-[16px] font-semibold">
                      {r.label}
                      <span aria-hidden="true" className="text-fg-muted">›</span>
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
