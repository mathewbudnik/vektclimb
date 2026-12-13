// /setter/$gym/users: the gym's setting team, like Plastic's Settings → Users. Admins add people by email; there is
// no sign-up, so nobody else can get in. Reached from the Setters page's "Add or remove setters"; the back arrow returns there.
import { useParams } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { isPracticeSlug, type SetterRole } from '@vekt/shared';
import { Choice, chip } from './fields';

const ROLES = [
  { value: 'setter', label: 'Setter' },
  { value: 'admin', label: 'Admin' },
];
import { SetterError, call, useRefreshSetter, useSetterGym, useSetterMe } from './api';
import { changeRole } from './apiAdmin';
import { Note, SetterShell, primary } from './SetterShell';

const input = 'min-h-11 w-full rounded-lg border border-hair-strong bg-bg px-3 text-[16px] outline-none focus:border-fg';

export function UsersScreen() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const gym = useSetterGym(slug);
  const me = useSetterMe();
  const refresh = useRefreshSetter();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<SetterRole>('setter');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (gym.isPending) return <SetterShell title="Users"><Note>Loading…</Note></SetterShell>;
  if (gym.isError || !gym.data) return <SetterShell title="Users"><Note>You don’t have access to this gym.</Note></SetterShell>;
  const g = gym.data;
  const shell = { slug: g.slug, name: g.name, role: g.role };
  const back = { to: `/setter/${g.slug}/setters`, label: 'Back to Setters' };
  if (isPracticeSlug(g.slug)) return <SetterShell gym={shell} title="Users" back={back}><Note>The practice copy has the real gym’s team. Add or remove people in the real gym.</Note></SetterShell>;
  if (g.role !== 'admin') return <SetterShell gym={shell} title="Users" back={back}><Note>Only admins can change the team.</Note></SetterShell>;

  const add = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await call('POST', `/gyms/${slug}/staff`, { email, name, role });
      setEmail('');
      setName('');
      setRole('setter');
      await refresh();
    } catch (err) {
      setError(err instanceof SetterError && err.code === 'invalid' ? 'Check the email and name.' : 'That didn’t save. Try again.');
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id: string, who: string) => {
    if (!window.confirm(`Remove ${who} from ${g.name}? They lose access straight away. Their climbs keep their name.`)) return;
    try {
      await call('DELETE', `/gyms/${slug}/staff/${id}`);
      await refresh();
    } catch (err) {
      setError(err instanceof SetterError && err.code === 'self' ? 'You can’t remove yourself.' : 'That didn’t go through. Try again.');
    }
  };

  const changeRoleOf = async (id: string, next: SetterRole) => {
    setError(null);
    try {
      await changeRole(slug, id, next);
      await refresh();
    } catch (err) {
      setError(err instanceof SetterError && err.code === 'last_admin' ? 'The gym needs at least one admin. Make someone else an admin first.' : 'That didn’t go through. Try again.');
    }
  };

  return (
    <SetterShell gym={shell} title="Users" back={back}>
      <form onSubmit={add} className="grid grid-cols-[minmax(0,1fr)] gap-3 border-b border-hair px-4 py-4 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end lg:px-8">
        <label className="flex flex-col gap-1 text-[15px] font-semibold">
          Email
          <input className={input} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-[15px] font-semibold">
          Name
          <input className={input} required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <Choice label="Role" value={role} options={ROLES} onChange={(v) => setRole(v as SetterRole)} />
        <button type="submit" className={primary} disabled={busy || !email.includes('@') || !name.trim()}>
          Add
        </button>
      </form>
      {error && <p className="px-4 pt-3 text-[15px] text-ink-vermilion-text lg:px-8" role="alert">{error}</p>}
      <ul className="divide-y divide-hair">
        {g.staff.map((s) => (
          <li key={s.id} className="flex min-h-16 items-center gap-3 px-4 lg:px-8">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[17px] font-semibold">{s.name}</p>
              <p className="truncate text-[13px] text-fg-muted">
                {s.email}
                {!s.joined && ' · hasn’t signed in yet'}
              </p>
            </div>
            <div role="group" aria-label={`Role for ${s.name}`} className="flex shrink-0 gap-1">
              {ROLES.map((r) => (
                <button key={r.value} type="button" className={chip} aria-pressed={s.role === r.value} onClick={() => s.role !== r.value && void changeRoleOf(s.id, r.value as SetterRole)}>
                  {r.label}
                </button>
              ))}
            </div>
            {s.email !== me.data?.email && (
              <button type="button" className="min-h-11 rounded-full px-3 text-[15px] font-semibold text-ink-vermilion-text" onClick={() => remove(s.id, s.name)}>
                Remove
              </button>
            )}
          </li>
        ))}
      </ul>
      {g.staff.length === 0 && <Note>Nobody on the team yet.</Note>}
    </SetterShell>
  );
}
