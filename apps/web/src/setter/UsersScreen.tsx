// /setter/$gym/users: the gym's setting team, like Plastic's Settings → Users. Admins add people by email; there is
// no sign-up, so nobody else can get in. Each person is a row that opens their sheet (role, remove).
// In Settings, and reached from the Setters page's "Add or remove setters", where Back then returns.
import { useParams } from '@tanstack/react-router';
import { useId, useState, type FormEvent } from 'react';
import type { SetterRole, SetterStaff } from '@vekt/shared';
import { SheetRow } from '../design/sheetKit';
import { Btn, Choice, Field, Rows, Segmented, input } from './fields';
import { Sheet } from './Sheet';

const ROLES = [
  { value: 'setter', label: 'Setter' },
  { value: 'admin', label: 'Admin' },
];
import { SetterError, call, useRefreshSetter, useSetterGym, useSetterMe } from './api';
import { changeRole } from './apiAdmin';
import { BottomAction } from '../design/foot';
import { AddButton } from './frame';
import { Note, SetterShell } from './SetterShell';

/** One person's sheet: their role, and Remove behind a confirm (nobody removes themselves). */
function PersonSheet({ person, gymName, self, error, onRole, onRemove, onClose }: {
  person: SetterStaff;
  gymName: string;
  self: boolean;
  error: string | null;
  onRole: (role: SetterRole) => void;
  onRemove: () => Promise<void>;
  onClose: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const remove = async () => {
    setBusy(true);
    await onRemove();
    setBusy(false);
  };
  return (
    <Sheet label={person.name} onClose={onClose}>
      <h2>{person.name}</h2>
      <p className="-mt-2 truncate text-[15px] text-fg-muted">
        {person.email}
        {!person.joined && ' · hasn’t signed in yet'}
      </p>
      <Segmented label={`Role for ${person.name}`} value={person.role} options={ROLES as { value: SetterRole; label: string }[]} onChange={(r) => person.role !== r && onRole(r)} />
      {error && <p className="text-[15px] text-ink-vermilion-text" role="alert">{error}</p>}
      {!self &&
        (confirm ? (
          <div className="flex flex-wrap items-center gap-2" role="alert">
            <p className="w-full text-[15px]">Remove {person.name} from {gymName}? They lose access straight away. Their climbs keep their name.</p>
            <Btn kind="danger" disabled={busy} onClick={() => void remove()}>Yes, remove</Btn>
            <Btn onClick={() => setConfirm(false)}>Keep</Btn>
          </div>
        ) : (
          <Btn kind="danger" className="self-start" aria-label={`Remove ${person.name}`} onClick={() => setConfirm(true)}>
            Remove
          </Btn>
        ))}
    </Sheet>
  );
}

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
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const formId = useId();

  if (gym.isPending) return <SetterShell title="Users"><Note>Loading…</Note></SetterShell>;
  if (gym.isError || !gym.data) return <SetterShell title="Users"><Note>You don’t have access to this gym.</Note></SetterShell>;
  const g = gym.data;
  const shell = { slug: g.slug, name: g.name, role: g.role };
  if (g.role !== 'admin') return <SetterShell gym={shell} title="Users"><Note>Only admins can change the team.</Note></SetterShell>;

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
      setAdding(false);
    } catch (err) {
      setError(err instanceof SetterError && err.code === 'invalid' ? 'Check the email and name.' : 'That didn’t save. Try again.');
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id: string) => {
    setError(null);
    try {
      await call('DELETE', `/gyms/${slug}/staff/${id}`);
      setOpen(null);
      await refresh();
    } catch (err) {
      setError(err instanceof SetterError && err.code === 'self' ? 'You can’t remove yourself.' : 'That didn’t go through. Try again.');
    }
  };

  const person = g.staff.find((s) => s.id === open);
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
    <SetterShell gym={shell} title="Users" action={<AddButton label="Add a user" onClick={() => { setError(null); setAdding(true); }} />}>
      {adding && (
        <Sheet label="Add a user" onClose={() => { setError(null); setAdding(false); }}>
          <h2>Add a user</h2>
          <form id={formId} onSubmit={add} className="flex flex-col gap-4">
            <Field label="Email">
              <input className={input} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label="Name">
              <input className={input} required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Choice label="Role" value={role} options={ROLES} onChange={(v) => setRole(v as SetterRole)} />
          </form>
          {error && <p className="text-[15px] text-ink-vermilion-text" role="alert">{error}</p>}
          <BottomAction>
            <Btn kind="fill" type="submit" form={formId} className="w-full" disabled={busy || !email.includes('@') || !name.trim()}>
              Add user
            </Btn>
          </BottomAction>
        </Sheet>
      )}
      {error && !person && !adding && <p className="px-4 pt-3 text-[15px] text-ink-vermilion-text lg:px-8" role="alert">{error}</p>}
      <div className="mx-4 mt-4 lg:mx-8"><Rows>
        {g.staff.map((s) => (
          <SheetRow
            key={s.id}
            title={s.name}
            sub={s.joined ? s.email : `${s.email} · hasn’t signed in yet`}
            value={ROLES.find((r) => r.value === s.role)?.label}
            data={`staff-${s.id}`}
            onTap={() => { setError(null); setOpen(s.id); }}
            attrs={{ 'aria-label': `Edit ${s.name}` }}
          />
        ))}
      </Rows></div>
      {g.staff.length === 0 && <Note>Nobody on the team yet.</Note>}
      {person && (
        <PersonSheet
          person={person}
          gymName={g.name}
          self={person.email === me.data?.email}
          error={error}
          onRole={(r) => void changeRoleOf(person.id, r)}
          onRemove={() => remove(person.id)}
          onClose={() => { setError(null); setOpen(null); }}
        />
      )}
    </SetterShell>
  );
}
