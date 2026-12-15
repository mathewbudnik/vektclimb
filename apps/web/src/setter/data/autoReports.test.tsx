// The automated reports screen: the banner, a config row, a run row, the contacts-first state and the sandboxed run page.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AutoReportConfig, Contact } from '@vekt/shared';
import { SetterError } from '../api';
import { AutoReportsView, ReportSheet, RunPage, autoReportError } from './AutoReportsScreen';

const contacts: Contact[] = [
  { id: 'k1', firstName: 'Amy', lastName: 'Lee', email: 'amy@example.com', role: '' },
  { id: 'k2', firstName: 'Bo', lastName: '', email: 'bo@example.com', role: '' },
];
const config: AutoReportConfig = {
  id: 'c1',
  name: 'Head office',
  period: 'month',
  contactIds: ['k1', 'k2'],
  runs: [{ id: 'r1', from: '2026-11-01', to: '2026-11-30', createdAt: 1, sent: false, sendNote: 'email_off' }],
};
const BANNER = 'Email sending is off. Reports are made and kept here, but nobody is emailed yet.';

const show = (configs: AutoReportConfig[], list: Contact[] = contacts) =>
  renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><AutoReportsView slug="sst" configs={configs} contacts={list} /></QueryClientProvider>);

describe('the automated reports screen', () => {
  it('always shows the email-off banner, even with nothing set up', () => {
    const page = show([]);
    expect(page).toContain(BANNER);
    expect(page).toContain('No automated reports yet.');
  });

  it('reads a config as period and contact count; its sheet has its runs and Make it now', () => {
    const page = show([config]);
    expect(page).toContain(BANNER);
    expect(page).toContain('Head office');
    expect(page).toContain('Monthly · 2 contacts');
    expect(page).toContain('data-row="auto-report-c1"');
    const sheet = renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><ReportSheet slug="sst" config={config} contacts={contacts} onClose={() => undefined} /></QueryClientProvider>);
    expect(sheet).toContain('Nov 1 – Nov 30, 2026');
    expect(sheet).toContain('Not emailed');
    expect(sheet).toContain('Make it now');
    expect(sheet).toContain('Remove Head office');
  });

  it('says one contact in the singular and Quarterly for a quarter', () => {
    expect(show([{ ...config, period: 'quarter', contactIds: ['k1'], runs: [] }])).toContain('Quarterly · 1 contact<');
  });

  it('sends the head setter to add contacts first when there are none', () => {
    const page = show([], []);
    expect(page).toContain('Add contacts first');
    expect(page).toContain('href="/setter/sst/contacts"');
  });

  it('shows a run in a sandboxed iframe at full width', () => {
    const page = renderToStaticMarkup(<RunPage html="<p>Hi</p>" />);
    expect(page).toContain('sandbox=""');
    expect(page).toContain('&lt;p&gt;Hi&lt;/p&gt;');
    expect(page).toContain('w-full');
  });

  it('says in plain words when a contact is no longer there', () => {
    expect(autoReportError(new SetterError(400, 'bad_contact'))).toBe('One of those contacts is no longer there. Reload and pick again.');
    expect(autoReportError(new SetterError(409, 'not_run_by_vekt'))).toBe('This gym’s sets still come from Plastic, so there’s nothing to report yet.');
    expect(autoReportError(new SetterError(404, 'not_found'))).toBe('That report is gone. Reload the page.');
    expect(autoReportError(new Error('x'))).toBe('That didn’t save. Try again.');
  });
});
