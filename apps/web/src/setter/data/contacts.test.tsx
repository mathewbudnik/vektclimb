// The contacts screen: empty state, a listed contact, and the plain-words message for a taken email.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Contact } from '@vekt/shared';
import { SetterError } from '../api';
import { ContactSheet, ContactsForm, contactError } from './ContactsScreen';

const show = (contacts: Contact[]) =>
  renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><ContactsForm slug="sst" contacts={contacts} /></QueryClientProvider>);

describe('the contacts screen', () => {
  it('with no contacts says so and offers the add form', () => {
    const page = show([]);
    expect(page).toContain('No contacts yet. Contacts get the gym’s automated reports.');
    expect(page).toContain('Add a contact');
  });

  it('lists each contact as a row that opens its sheet, where it can be removed', () => {
    const amy = { id: 'a', firstName: 'Amy', lastName: 'Lee', email: 'amy@example.com', role: 'Manager' };
    const page = show([amy]);
    expect(page).toContain('Amy Lee');
    expect(page).toContain('amy@example.com · Manager');
    expect(page).toContain('data-row="contact-a"');
    expect(page).toContain('Edit Amy Lee');
    expect(page).not.toContain('No contacts yet.');
    const sheet = renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><ContactSheet slug="sst" contact={amy} onClose={() => undefined} /></QueryClientProvider>);
    expect(sheet).toContain('value="Amy"');
    expect(sheet).toContain('Remove Amy Lee');
    expect(sheet).toMatch(/<button[^>]*>Save<\/button>/);
  });

  it('says a taken email is already a contact, and anything else did not save', () => {
    expect(contactError(new SetterError(409, 'email_taken'))).toBe('That email is already a contact.');
    expect(contactError(new SetterError(400, 'invalid', [], undefined, undefined, undefined, 'email'))).toBe('That email doesn’t look right.');
    expect(contactError(new Error('x'))).toBe('That didn’t save. Try again.');
  });
});
