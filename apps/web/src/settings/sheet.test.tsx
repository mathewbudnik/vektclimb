import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { bodySummary } from './AccountPages';
import { fetchAccountEmail } from './hooks';
import { gameKinds, pushBlocker, pushSummary } from './NotificationsPage';
import { FactRow, SwitchRow } from './rows';
import { popPage, pushPage } from './sheetStack';

describe('settings sheet', () => {
  it('pages push on top and pop back, never past the root', () => {
    const one = pushPage(['root'], 'name');
    expect(one).toEqual(['root', 'name']);
    expect(popPage(one)).toEqual(['root']);
    expect(popPage(['root'])).toEqual(['root']);
  });

  it('the height and reach row is short enough to sit beside its title', () => {
    expect(bodySummary({ heightCm: 178, reachCm: 183 })).toBe('178, 183 cm');
    expect(bodySummary({ heightCm: 178, reachCm: null })).toBe('178 cm');
    expect(bodySummary({ heightCm: null, reachCm: 183 })).toBe('Reach 183 cm');
    expect(bodySummary({ heightCm: null, reachCm: null })).toBe('Not set');
  });

  it('parked crews and divisions take their two pushes off the list', () => {
    const keys = (p: { crews: boolean; divisions: boolean }) => gameKinds(p).map((k) => k.key);
    expect(keys({ crews: true, divisions: true })).toEqual(['wallTaken', 'newSet', 'quiet']);
    expect(keys({ crews: false, divisions: false })).toEqual(['wallTaken', 'newSet', 'league', 'crewSend', 'quiet']);
  });

  it('says why there is no push switch, and what the root row shows', () => {
    expect(pushBlocker('denied')).toContain('blocked');
    expect(pushBlocker('ready')).toBeNull();
    expect(pushBlocker('on')).toBeNull();
    expect(pushSummary('on')).toBe('On');
    expect(pushSummary('ready')).toBe('Off');
  });

  it('reads the email from the session route, and hides the row when there is none', async () => {
    const answer = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
    expect(await fetchAccountEmail(answer(200, { session: {}, user: { email: 'a@b.co' } }))).toBe('a@b.co');
    expect(await fetchAccountEmail(answer(200, null))).toBeNull();
    expect(await fetchAccountEmail(answer(401, {}))).toBeNull();
    expect(await fetchAccountEmail(answer(200, { user: { email: '' } }))).toBeNull();
  });

  it('a switch row is a labelled switch; null waits and is not pressable', () => {
    const html = (on: boolean | null) =>
      renderToStaticMarkup(
        <QueryClientProvider client={new QueryClient()}>
          <SwitchRow label="Private account" on={on} onToggle={() => {}} />
        </QueryClientProvider>,
      );
    expect(html(true)).toContain('role="switch"');
    expect(html(true)).toContain('aria-checked="true"');
    expect(html(false)).toContain('aria-checked="false"');
    expect(html(null)).toContain('aria-disabled="true"');
    expect(html(null)).toContain('aria-busy="true"');
    expect(renderToStaticMarkup(<FactRow title="Email" value="a@b.co" />)).not.toContain('<button');
  });
});
