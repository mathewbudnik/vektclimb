// /setter/$gym/users: the gym's setting team, like Plastic's Settings → Users. Admins add people by email; there is
// no sign-up, so nobody else can get in. Reached from the Setters page's "Add or remove setters"; the back arrow returns there.
import { useParams } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import type { SetterRole } from '@vekt/shared';
import { Btn, Choice, Field, Rows, Segmented, input } from './fields';

const ROLES = [
  { value: 'setter', label: 'Setter' },
  { value: 'admin', label: 'Admin' },
];
import { SetterError, call, useRefreshSetter, useSetterGym, useSetterMe } from './api';
import { changeRole } from './apiAdmin';
import { Note, SetterShell } from './SetterShell';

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
      <form onSubmit={add} className="grid grid-cols-[minmax(0,1fr)] gap-4 px-4 pt-5 pb-2 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end lg:px-8">
        <Field label="Email">
          <input className={input} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Name">
          <input className={input} required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Choice label="Role" value={role} options={ROLES} onChange={(v) => setRole(v as SetterRole)} />
        <Btn kind="fill" type="submit" disabled={busy || !email.includes('@') || !name.trim()}>
          Add
        </Btn>
      </form>
      {error && <p className="px-4 pt-3 text-[15px] text-ink-vermilion-text lg:px-8" role="alert">{error}</p>}
      <div className="mx-4 mt-4 lg:mx-8"><Rows>
        {g.staff.map((s) => (
          <div key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
            <div className="min-w-0 flex-1 basis-full">
              <p className="truncate text-[16px] font-semibold">{s.name}</p>
              <p className="truncate text-[13px] text-fg-muted">
                {s.email}
                {!s.joined && ' · hasn’t signed in yet'}
              </p>
            </div>
            <Segmented label={`Role for ${s.name}`} fit value={s.role} options={ROLES as { value: SetterRole; label: string }[]} onChange={(r) => s.role !== r && void changeRoleOf(s.id, r)} />
            {s.email !== me.data?.email && (
              <Btn kind="danger" className="ml-auto" onClick={() => remove(s.id, s.name)}>
                Remove
              </Btn>
            )}
          </div>
        ))}
      </Rows></div>
      {g.staff.length === 0 && <Note>Nobody on the team yet.</Note>}
    </SetterShell>
  );
}
