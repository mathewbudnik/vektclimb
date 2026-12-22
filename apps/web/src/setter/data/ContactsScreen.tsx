// /setter/$gym/contacts (admins): the people who would get the gym's automated reports. Each contact is a row that opens
// its sheet (edit, remove); + by the title opens the same sheet to add one. Nothing is sent yet.
import { useParams } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import type { Contact, NewContact } from '@vekt/shared';
import { SheetRow } from '../../design/sheetKit';
import { SetterError, useSetterGym } from '../api';
import { DATA_KEYS, addContact, removeContact, saveContact, useContacts } from '../apiData';
import { Btn, Field, Rows, input } from '../fields';
import { AddButton, HeadAction } from '../frame';
import { Note, SetterShell } from '../SetterShell';
import { Sheet } from '../Sheet';

const BLANK: NewContact = { firstName: '', lastName: '', email: '', role: '' };

/** What the screen says when a save fails: a taken email in plain words, a bad address, or a generic retry. */
export function contactError(e: unknown): string {
  if (e instanceof SetterError && e.status === 409 && e.code === 'email_taken') return 'That email is already a contact.';
  if (e instanceof SetterError && e.status === 400 && e.field === 'email') return 'That email doesn’t look right.';
  return 'That didn’t save. Try again.';
}

const fullName = (c: { firstName: string; lastName: string }) => `${c.firstName} ${c.lastName}`.trim();

/** One contact's sheet: its fields, Save (or Add for a new one) in the footer, and Remove, which asks first. */
export function ContactSheet({ slug, contact, onClose }: { slug: string; contact: Contact | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<NewContact>(contact ?? BLANK);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The footer's button submits the form from outside it, so Enter in a field saves, as it did before the sheet.
  const formId = useId();
  const name = contact ? fullName(contact) : '';
  const ok = draft.firstName.trim() !== '' && draft.email.trim() !== '';
  const run = async (job: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await job();
      await qc.invalidateQueries({ queryKey: DATA_KEYS.contacts(slug) });
      onClose();
    } catch (e) {
      setError(contactError(e));
      setBusy(false);
    }
  };
  const save = () => (ok && !busy ? run(() => (contact ? saveContact(contact.id, draft) : addContact(slug, draft))) : undefined);
  const set = (k: keyof NewContact) => (e: { target: { value: string } }) => setDraft({ ...draft, [k]: e.target.value });
  return (
    <Sheet
      label={contact ? `Contact ${name}` : 'Add a contact'}
      onClose={onClose}
      footer={
        <Btn kind="fill" type="submit" form={formId} className="w-full" disabled={busy || !ok}>
          {contact ? 'Save' : 'Add'}
        </Btn>
      }
    >
      <h2>{contact ? name : 'Add a contact'}</h2>
      <form id={formId} className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <Field label="First name"><input className={input} maxLength={40} value={draft.firstName} onChange={set('firstName')} /></Field>
        <Field label="Last name"><input className={input} maxLength={40} value={draft.lastName} onChange={set('lastName')} /></Field>
        <Field label="Email"><input type="email" className={input} maxLength={120} value={draft.email} onChange={set('email')} /></Field>
        <Field label="Role"><input className={input} maxLength={40} placeholder="Manager, owner…" value={draft.role} onChange={set('role')} /></Field>
      </form>
      {error && <p className="text-[15px] text-ink-vermilion-text" role="alert">{error}</p>}
      {contact &&
        (confirm ? (
          <div className="flex flex-wrap items-center gap-2" role="alert">
            <p className="w-full text-[15px]">Remove {name} from the contacts?</p>
            <Btn kind="danger" disabled={busy} onClick={() => void run(() => removeContact(contact.id))}>Yes, remove</Btn>
            <Btn onClick={() => setConfirm(false)}>Keep</Btn>
          </div>
        ) : (
          <Btn kind="danger" className="self-start" aria-label={`Remove ${name}`} onClick={() => setConfirm(true)}>
            Remove
          </Btn>
        ))}
    </Sheet>
  );
}

export function ContactsForm({ slug, contacts }: { slug: string; contacts: Contact[] }) {
  // The contact whose sheet is open, 'new' for the add sheet.
  const [open, setOpen] = useState<string | null>(null);
  const editing = open && open !== 'new' ? (contacts.find((c) => c.id === open) ?? null) : null;
  return (
    <div className="flex flex-col gap-5 px-4 py-5 lg:max-w-xl lg:px-8">
      {contacts.length === 0 ? (
        <p className="text-[15px] text-fg-muted">No contacts yet. Contacts get the gym’s automated reports.</p>
      ) : (
        <Rows>
          {contacts.map((c) => (
            <SheetRow key={c.id} title={fullName(c)} sub={c.role ? `${c.email} · ${c.role}` : c.email} data={`contact-${c.id}`} onTap={() => setOpen(c.id)} attrs={{ 'aria-label': `Edit ${fullName(c)}` }} />
          ))}
        </Rows>
      )}
      <HeadAction>
        <AddButton label="Add a contact" onClick={() => setOpen('new')} />
      </HeadAction>
      {open && (open === 'new' || editing) && <ContactSheet key={open} slug={slug} contact={editing} onClose={() => setOpen(null)} />}
    </div>
  );
}

export function ContactsScreen() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const gym = useSetterGym(slug);
  const contacts = useContacts(slug);
  const title = 'Contacts';
  if (gym.isPending) return <SetterShell column="lg:max-w-xl" title={title}><Note>Loading…</Note></SetterShell>;
  if (!gym.data) return <SetterShell column="lg:max-w-xl" title={title}><Note>You don’t have access to this gym, or it doesn’t exist.</Note></SetterShell>;
  const shell = { slug: gym.data.slug, name: gym.data.name, role: gym.data.role };
  if (gym.data.role !== 'admin') return <SetterShell column="lg:max-w-xl" gym={shell} title={title}><Note>Only admins can see the contacts.</Note></SetterShell>;
  if (contacts.isPending) return <SetterShell column="lg:max-w-xl" gym={shell} title={title}><Note>Loading…</Note></SetterShell>;
  if (!contacts.data) return <SetterShell column="lg:max-w-xl" gym={shell} title={title}><Note>The contacts didn’t load. Reload and try again.</Note></SetterShell>;
  return (
    <SetterShell column="lg:max-w-xl" gym={shell} title={title}>
      <ContactsForm slug={slug} contacts={contacts.data} />
    </SetterShell>
  );
}
