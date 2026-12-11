// The contacts screen: empty state, a listed contact, and the plain-words message for a taken email.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Contact } from '@vekt/shared';
import { SetterError } from '../api';
import { ContactsForm, contactError } from './ContactsScreen';

const show = (contacts: Contact[]) =>
  renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><ContactsForm slug="sst" contacts={contacts} /></QueryClientProvider>);

describe('the contacts screen', () => {
  it('with no contacts says so and offers the add form', () => {
    const page = show([]);
    expect(page).toContain('No contacts yet. Contacts get the gym’s automated reports.');
    expect(page).toContain('Add a contact');
  });

  it('lists each contact with Edit and Remove', () => {
    const page = show([{ id: 'a', firstName: 'Amy', lastName: 'Lee', email: 'amy@example.com', role: 'Manager' }]);
    expect(page).toContain('Amy Lee');
    expect(page).toContain('amy@example.com');
    expect(page).toContain('Manager');
    expect(page).toContain('Edit Amy Lee');
    expect(page).toContain('Remove Amy Lee');
    expect(page).not.toContain('No contacts yet.');
  });

  it('says a taken email is already a contact, and anything else did not save', () => {
    expect(contactError(new SetterError(409, 'email_taken'))).toBe('That email is already a contact.');
    expect(contactError(new SetterError(400, 'invalid', [], undefined, undefined, undefined, 'email'))).toBe('That email doesn’t look right.');
    expect(contactError(new Error('x'))).toBe('That didn’t save. Try again.');
  });
});
