// /setter/$gym/contacts (admins): the people who would get the gym's automated reports. A list, an add form, and edit
// and remove on each contact. Nothing is sent yet.
import { useParams } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { Contact, NewContact } from '@vekt/shared';
import { SetterError, useSetterGym } from '../api';
import { DATA_KEYS, addContact, removeContact, saveContact, useContacts } from '../apiData';
import { Field, chipTall, input } from '../fields';
import { Note, SetterShell, primary } from '../SetterShell';

const BLANK: NewContact = { firstName: '', lastName: '', email: '', role: '' };

/** What the screen says when a save fails: a taken email in plain words, a bad address, or a generic retry. */
export function contactError(e: unknown): string {
  if (e instanceof SetterError && e.status === 409 && e.code === 'email_taken') return 'That email is already a contact.';
  if (e instanceof SetterError && e.status === 400 && e.field === 'email') return 'That email doesn’t look right.';
  return 'That didn’t save. Try again.';
}

const fullName = (c: { firstName: string; lastName: string }) => `${c.firstName} ${c.lastName}`.trim();

function ContactFields({ value, onChange, onSubmit, busy, submitLabel, onCancel, error }: {
  value: NewContact;
  onChange: (v: NewContact) => void;
  onSubmit: () => void;
  busy: boolean;
  submitLabel: string;
  onCancel?: () => void;
  error: string | null;
}) {
  const ok = value.firstName.trim() !== '' && value.email.trim() !== '';
  const set = (k: keyof NewContact) => (e: { target: { value: string } }) => onChange({ ...value, [k]: e.target.value });
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (ok && !busy) onSubmit(); }}>
      <Field label="First name"><input className={input} maxLength={40} value={value.firstName} onChange={set('firstName')} /></Field>
      <Field label="Last name"><input className={input} maxLength={40} value={value.lastName} onChange={set('lastName')} /></Field>
      <Field label="Email"><input type="email" className={input} maxLength={120} value={value.email} onChange={set('email')} /></Field>
      <Field label="Role"><input className={input} maxLength={40} placeholder="Manager, owner…" value={value.role} onChange={set('role')} /></Field>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={primary} disabled={busy || !ok}>{submitLabel}</button>
        {onCancel && <button type="button" className={chipTall} onClick={onCancel}>Cancel</button>}
      </div>
      {error && <p className="text-[15px] text-ink-vermilion-text" role="alert">{error}</p>}
    </form>
  );
}

function ContactRow({ slug, contact }: { slug: string; contact: Contact }) {
  const qc = useQueryClient();
  const [mode, setMode] = useState<'view' | 'edit' | 'confirm'>('view');
  const [draft, setDraft] = useState<NewContact>(contact);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: DATA_KEYS.contacts(slug) });
  const run = async (job: () => Promise<unknown>, done: () => void) => {
    setBusy(true);
    setError(null);
    try {
      await job();
      await refresh();
      done();
    } catch (e) {
      setError(contactError(e));
    } finally {
      setBusy(false);
    }
  };
  const name = fullName(contact);
  if (mode === 'edit') {
    return (
      <li className="rounded-xl border border-hair p-3">
        <ContactFields value={draft} onChange={setDraft} busy={busy} error={error} submitLabel="Save" onCancel={() => { setMode('view'); setError(null); }}
          onSubmit={() => run(() => saveContact(contact.id, draft), () => setMode('view'))} />
      </li>
    );
  }
  return (
    <li className="flex flex-col gap-2 rounded-xl border border-hair p-3">
      <div>
        <p className="text-[16px] font-semibold">{name}</p>
        <p className="text-[15px] text-fg-muted">{contact.email}</p>
        {contact.role && <p className="text-[14px] text-fg-muted">{contact.role}</p>}
      </div>
      {mode === 'confirm' ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-[15px]">Remove {name} from the contacts?</p>
          <button type="button" className={chipTall} disabled={busy} onClick={() => run(() => removeContact(contact.id), () => undefined)}>Yes, remove</button>
          <button type="button" className={chipTall} onClick={() => setMode('view')}>Keep</button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={chipTall} aria-label={`Edit ${name}`} onClick={() => { setDraft(contact); setMode('edit'); }}>Edit</button>
          <button type="button" className={chipTall} aria-label={`Remove ${name}`} onClick={() => setMode('confirm')}>Remove</button>
        </div>
      )}
      {error && <p className="text-[15px] text-ink-vermilion-text" role="alert">{error}</p>}
    </li>
  );
}

export function ContactsForm({ slug, contacts }: { slug: string; contacts: Contact[] }) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<NewContact>(BLANK);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const add = async () => {
    setBusy(true);
    setError(null);
    try {
      await addContact(slug, draft);
      await qc.invalidateQueries({ queryKey: DATA_KEYS.contacts(slug) });
      setDraft(BLANK);
    } catch (e) {
      setError(contactError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col gap-5 px-4 py-5 lg:max-w-xl lg:px-8">
      {contacts.length === 0 ? (
        <p className="text-[15px] text-fg-muted">No contacts yet. Contacts get the gym’s automated reports.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {contacts.map((c) => <ContactRow key={c.id} slug={slug} contact={c} />)}
        </ul>
      )}
      <section className="flex flex-col gap-3">
        <h2 className="text-[16px] font-semibold">Add a contact</h2>
        <ContactFields value={draft} onChange={setDraft} busy={busy} error={error} submitLabel="Add" onSubmit={add} />
      </section>
    </div>
  );
}

export function ContactsScreen() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const gym = useSetterGym(slug);
  const contacts = useContacts(slug);
  const title = 'Contacts';
  if (gym.isPending) return <SetterShell title={title}><Note>Loading…</Note></SetterShell>;
  if (!gym.data) return <SetterShell title={title}><Note>You don’t have access to this gym, or it doesn’t exist.</Note></SetterShell>;
  const shell = { slug: gym.data.slug, name: gym.data.name, role: gym.data.role };
  if (gym.data.role !== 'admin') return <SetterShell gym={shell} title={title}><Note>Only admins can see the contacts.</Note></SetterShell>;
  if (contacts.isPending) return <SetterShell gym={shell} title={title}><Note>Loading…</Note></SetterShell>;
  if (!contacts.data) return <SetterShell gym={shell} title={title}><Note>The contacts didn’t load. Reload and try again.</Note></SetterShell>;
  return (
    <SetterShell gym={shell} title={title}>
      <ContactsForm slug={slug} contacts={contacts.data} />
    </SetterShell>
  );
}
