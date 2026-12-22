import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory, createRootRoute, createRouter } from '@tanstack/react-router';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SettingsSheet, heldByGate, settingsStart } from '../mapfirst/sheets/SettingsSheet';
import { signOutFlow } from './signOut';
import { ME_KEY } from '../session';
import { GOES, bodySummary, confirmDelete, goesFor } from './AccountPages';
import { answerAsk, openAsk } from '../design/confirm';
import { fetchAccountEmail } from './hooks';
import { gameKinds, pushBlocker, pushSummary } from './NotificationsPage';
import { FactRow, SwitchRow } from './rows';
import { popPage, pushPage, usePageStack } from './sheetStack';
import { startLayers, syncLayers } from '../map/backLayers';

/**
 * The settings sheet as the host renders it, at `path`. The me query never answers in a static render, so it is loading
 * unless `me` is given: null for signed out, or the player (the query key is useMe's, at the default gym).
 */
async function sheetAt(path: string, me?: Record<string, unknown> | null): Promise<string> {
  const root = createRootRoute({ component: () => <SettingsSheet onClose={() => {}} /> });
  const router = createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: [path] }) });
  await router.load();
  const qc = new QueryClient();
  if (me !== undefined) qc.setQueryData([...ME_KEY, 'sst'], me);
  return renderToStaticMarkup(
    <QueryClientProvider client={qc}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

describe('settings sheet', () => {
  it('pages push on top and pop back, never past the root', () => {
    const one = pushPage(['root'], 'name');
    expect(one).toEqual(['root', 'name']);
    expect(popPage(one)).toEqual(['root']);
    expect(popPage(['root'])).toEqual(['root']);
  });

  /** The stack's page and depth as it opens, in a router whose history `setup` has moved along. */
  async function probe(start?: string, setup?: (h: ReturnType<typeof createMemoryHistory>) => void): Promise<string> {
    function Probe() {
      const s = usePageStack('root', start);
      return <i>{`${s.page}:${s.depth}`}</i>;
    }
    const history = createMemoryHistory({ initialEntries: ['/settings'] });
    setup?.(history);
    const router = createRouter({ routeTree: createRootRoute({ component: Probe }), history });
    await router.load();
    return renderToStaticMarkup(<RouterProvider router={router} />);
  }

  it('a stack can open with a page already pushed, so Back goes to the root', async () => {
    expect(await probe('delete')).toContain('delete:1');
    expect(await probe()).toContain('root:0');
    expect(await probe('root')).toContain('root:0');
  });

  it('a sheet opened again on one of its page entries opens on the pages it had; on another sheet\'s, on its root', async () => {
    const pushed = (h: ReturnType<typeof createMemoryHistory>) => {
      const stack = startLayers(h, '/settings');
      syncLayers(h, stack, 2, '/settings', ['account', 'name']);
      h.replace('/climb/c1');
      h.back();
    };
    expect(await probe(undefined, pushed)).toContain('account:1');
    expect(await probe(undefined, (h) => {
      syncLayers(h, startLayers(h, '/settings'), 1, '/settings', ['account']);
      h.push('/inbox', h.location.state as never);
    })).toContain('root:0');
  });

  it('a stack its address opened on a page comes back on it, and on the page pushed over it', async () => {
    expect(await probe('delete', (h) => {
      h.push('/settings/delete');
      syncLayers(h, startLayers(h, '/settings/delete'), 1, '/settings/delete', ['delete', 'export'], 1);
      h.push('/climb/c1');
      h.back();
    })).toContain('export:2');
  });

  it('/settings/delete opens the sheet on Delete account, with Back; /settings opens on the root', async () => {
    expect(settingsStart('/settings/delete')).toBe('delete');
    expect(settingsStart('/settings/delete/')).toBe('delete');
    expect(settingsStart('/settings')).toBeUndefined();
    expect(settingsStart('/settings/deleted')).toBeUndefined();
    const del = await sheetAt('/settings/delete');
    expect(del).toMatch(/data-sheet-title[^>]*>Delete account</);
    expect(del).toContain('data-sheet-page="delete"');
    expect(del).toContain('aria-label="Back"');
    const root = await sheetAt('/settings');
    expect(root).toMatch(/data-sheet-title[^>]*>Settings</);
    expect(root).not.toContain('aria-label="Back"');
  });

  it('a player a gate holds (new terms, name removed) opened at /settings/delete has only Close: Back would land on Settings', async () => {
    const player = { id: 'u1', displayName: 'Ann', birthYear: 1990, profileComplete: true, termsAccepted: true, nameReset: false, deletedAt: null };
    expect(heldByGate(player)).toBe(false);
    expect(heldByGate({ ...player, termsAccepted: false })).toBe(true);
    expect(heldByGate({ ...player, nameReset: true })).toBe(true);
    expect(heldByGate({ ...player, termsAccepted: false, deletedAt: 1 })).toBe(false);
    expect(heldByGate(null)).toBe(false);
    for (const held of [{ ...player, termsAccepted: false }, { ...player, nameReset: true }]) {
      const del = await sheetAt('/settings/delete', held);
      expect(del).toContain('data-sheet-page="delete"');
      expect(del).not.toContain('aria-label="Back"');
      expect(del).toContain('aria-label="Close"');
    }
    expect(await sheetAt('/settings/delete', player)).toContain('aria-label="Back"');
  });

  it('/settings/delete waits for the account; signed out or unfinished it offers sign-in back to that address, never the button', async () => {
    expect(await sheetAt('/settings/delete')).toContain('Loading');
    const out = await sheetAt('/settings/delete', null);
    expect(out).toContain('Sign in to change this.');
    expect(out).toMatch(/data-row="sign-in"[^>]*>.*Sign in</);
    expect(out).not.toContain('Delete my account');
    const unfinished = await sheetAt('/settings/delete', { id: 'u1', displayName: '', birthYear: null, profileComplete: false });
    expect(unfinished).toContain('Finish your profile');
    expect(unfinished).not.toContain('Delete my account');
  });

  it('the height and reach row is short enough to sit beside its title', () => {
    expect(bodySummary({ heightCm: 178, reachCm: 183 })).toBe('178, 183 cm');
    expect(bodySummary({ heightCm: 178, reachCm: null })).toBe('178 cm');
    expect(bodySummary({ heightCm: null, reachCm: 183 })).toBe('Reach 183 cm');
    expect(bodySummary({ heightCm: null, reachCm: null })).toBe('Not set');
  });

  it('what goes: with the switch on, the crew line only for someone in a crew (crews are parked)', () => {
    expect(goesFor(true, false)).toEqual(['Your name', 'Your sends', 'Your reactions', 'Your recap cards']);
    expect(goesFor(true, true)).toEqual(GOES);
    expect(goesFor(false, false)).toEqual(GOES);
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

describe('sign out', () => {
  it('a sign-out that answers asks who is signed in, then is done', async () => {
    const calls: string[] = [];
    const out = await signOutFlow(async () => void calls.push('post'), async () => void calls.push('me'), () => false);
    expect(out).toBe(true);
    expect(calls).toEqual(['post', 'me']);
  });

  // The app drops its token after any answered sign-out, a 5xx too: the failure line would say signed in while it isn't.
  it('a failed sign-out still asks who is signed in, and is done when nobody is', async () => {
    const calls: string[] = [];
    const fail = async () => {
      throw new Error('500');
    };
    expect(await signOutFlow(fail, async () => void calls.push('me'), () => true)).toBe(true);
    expect(calls).toEqual(['me']);
    expect(await signOutFlow(fail, async () => {}, () => false)).toBe(false);
  });
});

describe('delete account asks first (D16)', () => {
  it('the red button asks the one confirm, and only Delete goes on', async () => {
    const asked = confirmDelete();
    expect(openAsk()).toMatchObject({ text: 'Delete your account? You can restore it within 30 days.', yes: 'Delete', no: 'Cancel', destructive: true });
    answerAsk(false);
    expect(await asked).toBe(false);
    const sure = confirmDelete();
    answerAsk(true);
    expect(await sure).toBe(true);
  });

  it('nothing is deleted before the answer is Delete', () => {
    const src = readFileSync(join(__dirname, 'AccountPages.tsx'), 'utf8');
    const remove = src.slice(src.indexOf('async function remove()'));
    expect(remove).toMatch(/^async function remove\(\) \{\s*if \(!\(await confirmDelete\(\)\)\) return;/);
    expect(remove.indexOf('confirmDelete()')).toBeLessThan(remove.indexOf('deleteAccount()'));
  });
});
