// Send to Plastic on the web: the owner-only link on the board, and what a refusal says.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory, createRootRoute, createRouter } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SetterDay } from '@vekt/shared';
import { PlasticSendError, refusalText } from './apiPlastic';
import { PlasticSendLink } from './PlasticSendLink';

const DATE = '2026-12-16';
const day = (status: 'pending' | 'current' | null = 'pending') => ({ date: DATE, rev: 'r1', walls: [{ id: 'w1', set: status && { id: 's1', status, climbs: [] } }] }) as unknown as SetterDay;

/** The element inside a router, with the owner check answered (or not: anyone but an owner gets a 404). */
async function render(el: ReactNode, access: { enabled: boolean; runByVekt: boolean } | undefined): Promise<string> {
  const qc = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false, enabled: false } } });
  if (access) qc.setQueryData(['setter', 'plastic-access', 'sst'], access);
  const root = createRootRoute({ component: () => <QueryClientProvider client={qc}>{el}</QueryClientProvider> });
  const router = createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: ['/'] }) });
  await router.load();
  return renderToStaticMarkup(<RouterProvider router={router} />);
}

describe('PlasticSendLink', () => {
  it('shows only for an owner, on a day with a set, before or after Publish day', async () => {
    expect(await render(<PlasticSendLink slug="sst" day={day()} />, { enabled: true, runByVekt: true })).toContain('Send to Plastic');
    expect(await render(<PlasticSendLink slug="sst" day={day('current')} />, { enabled: true, runByVekt: true })).toContain('Send to Plastic');
    expect(await render(<PlasticSendLink slug="sst" day={day()} />, undefined)).toBe('');
    expect(await render(<PlasticSendLink slug="sst" day={day(null)} />, { enabled: true, runByVekt: true })).toBe('');
  });
});

describe('refusalText', () => {
  it('explains each refusal in words', () => {
    expect(refusalText(new PlasticSendError('stale', null))).toMatch(/wall changed/);
    expect(refusalText(new PlasticSendError('too_many', '12 climbs; adding to what is up is capped at 10'))).toBe('12 climbs; adding to what is up is capped at 10.');
    expect(refusalText(new PlasticSendError('plastic_failed', 'createWallSet failed: HTTP 500'))).toBe('Plastic stopped the send: createWallSet failed: HTTP 500. Open this page again to see what got there.');
    expect(refusalText(new Error('x'))).toBe('That didn’t go through. Try again.');
  });
});
