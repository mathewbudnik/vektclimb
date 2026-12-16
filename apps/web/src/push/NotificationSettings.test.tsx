import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PUSH_DEFAULTS, type PushPrefs } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { PushState } from './support';

// Crews, divisions and the feed are paused in a normal build (parked.ts); these tests are about them being on.
vi.stubEnv('VITE_EXTRAS_DEFAULT', '1');

const hook = vi.hoisted(() => ({ state: 'on' as string }));
vi.mock('./usePush', () => ({
  usePush: () => ({ state: hook.state, checked: true, busy: false, enable: async () => {}, disable: async () => {} }),
}));
vi.mock('./InstallSteps', () => ({ InstallSteps: () => <p>install steps</p> }));

const { NotificationSettings } = await import('./NotificationSettings');

const SOCIAL = ['Comments on my sessions', 'Comments after mine', 'Respect I get', 'New followers', 'Someone I follow sends a new grade'];
const GAME = ['Someone takes my wall', 'New sets at my gyms, and bounties', 'Week ends: league and bounties', 'A crewmate sends', 'Quiet hours (10pm to 8am)'];

function render(state: PushState, prefs: PushPrefs = PUSH_DEFAULTS): string {
  hook.state = state;
  return renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <NotificationSettings prefs={prefs} />
    </QueryClientProvider>,
  );
}

function checkedOf(html: string, label: string): string | undefined {
  const at = html.indexOf(label);
  return /aria-checked="(true|false)"/.exec(html.slice(at))?.[1];
}

describe('NotificationSettings social group', () => {
  it.each(['on', 'off', 'denied', 'unsupported', 'install-needed'] as const)('shows the heading, the line and the five switches when push is %s', (state) => {
    const html = render(state);
    expect(html).toContain('From other climbers');
    expect(html).toContain(state === 'on' ? 'These also hide them from your inbox.' : 'These switches hide them from your inbox.');
    for (const label of SOCIAL) expect(html).toContain(label);
  });

  it('shows the four game switches and quiet hours only when push is on', () => {
    for (const label of GAME) expect(render('on')).toContain(label);
    for (const state of ['off', 'denied', 'unsupported', 'install-needed'] as const) {
      for (const label of GAME) expect(render(state)).not.toContain(label);
    }
  });

  it('keeps the early message for each state', () => {
    expect(render('off')).toContain("aren&#x27;t switched on");
    expect(render('denied')).toContain('blocked');
    expect(render('unsupported')).toContain('can&#x27;t show');
    expect(render('install-needed')).toContain('install steps');
  });

  it('follows the prefs it is given', () => {
    const html = render('off', { ...PUSH_DEFAULTS, respect: false });
    expect(checkedOf(html, 'Respect I get')).toBe('false');
    expect(checkedOf(html, 'Comments on my sessions')).toBe('true');
  });
});
