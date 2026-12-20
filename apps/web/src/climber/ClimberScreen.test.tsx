import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ClimberProfile, Pyramid } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { signedOut } from './api';
import { ApiError } from '../session';
import { ClimberView, FollowToggle, type ClimberState } from './ClimberScreen';

// Crews, divisions and the feed are paused in a normal build (parked.ts); these tests are about them being on.
vi.stubEnv('VITE_EXTRAS_DEFAULT', '1');

vi.mock('./useClimber', () => ({ useClimber: () => ({ isPending: true }) }));

const pyr = (sends: number): Pyramid => ({
  sends,
  flashes: sends > 0 ? 1 : 0,
  hardest: sends > 0 ? 5 : null,
  rows: sends > 0 ? [{ grade: 5, sends, flashes: 1 }] : [],
});

const profile = (over: Partial<ClimberProfile> = {}): ClimberProfile => ({
  up: [],
  follows: null,
  userId: 'u-lena',
  name: 'Lena K.',
  own: false,
  privateAccount: false,
  followable: true,
  following: false,
  climbing: {
    hardest: 6,
    hardestFlash: null,
    pyramid: { d30: pyr(3), d90: pyr(5), all: pyr(9) },
    sessions: [
      { id: 'u-lena:sst:2026-12-01', gym: 'sst', day: '2026-12-01', sends: 4, flashes: 1, hardest: 'V5' },
      { id: 'u-lena:sst:2026-11-28', gym: 'sst', day: '2026-11-28', sends: 1, flashes: 0, hardest: null },
    ],
  },
  ...over,
});

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
const render = (state: ClimberState) =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <ClimberView state={state} onRetry={() => {}} go={() => {}} />
    </QueryClientProvider>,
  );
const ready = (p: ClimberProfile) => render({ status: 'ready', profile: p });

describe('ClimberView states', () => {
  it('loading', () => {
    const html = render({ status: 'loading' });
    expect(text(html)).toContain('Loading.');
    expect(html).toContain('aria-busy="true"');
  });

  it('missing', () => {
    const html = render({ status: 'missing' });
    expect(html).toContain('data-climber-missing');
    expect(text(html)).toContain("This climber isn't available.");
    expect(html).toMatch(/<a[^>]*href="\/feed"[^>]*>\s*Back to Feed/);
  });

  it('error has a Retry button', () => {
    const html = render({ status: 'error' });
    expect(text(html)).toContain("Couldn't load this climber.");
    expect(html).toMatch(/<button[^>]*min-h-11[^>]*>\s*Retry/);
  });
});

describe('ClimberView profile', () => {
  it('shows name, stats, pyramid and sessions', () => {
    const html = ready(profile());
    const t = text(html);
    expect(t).toContain('Lena K.');
    expect(t).toContain('Hardest V6');
    expect(t).toContain('Best flash –');
    expect(t).toContain('Grade pyramid');
    expect(html).toContain('data-pyramid');
    expect(t).toContain('Recent sessions');
    expect(t).toContain('Tuesday, Dec 1 · Silver Street');
    expect(t).toContain('4 sends · Hardest V5');
    expect(t).toContain('1 send');
    expect(t).not.toContain('1 send ·');
    expect(html).toContain('font-semibold');
    expect(html).toContain('>LK<');
  });

  it('wraps the pyramid in data-progress so its colours resolve', () => {
    expect(ready(profile())).toMatch(/data-progress[^>]*>.*data-pyramid/s);
  });

  it('session rows link to the session page', () => {
    const html = ready(profile());
    expect(html).toMatch(/<a[^>]*href="\/session\/u-lena%3Asst%3A2026-12-01"[^>]*data-climber-session="u-lena:sst:2026-12-01"|<a[^>]*data-climber-session="u-lena:sst:2026-12-01"[^>]*href="\/session\/u-lena%3Asst%3A2026-12-01"/);
  });

  it('empty pyramid and sessions have their own lines', () => {
    const climbing = { hardest: null, hardestFlash: null, pyramid: { d30: pyr(0), d90: pyr(0), all: pyr(0) }, sessions: [] };
    const t = text(ready(profile({ climbing })));
    expect(t).toContain('No sends to show yet.');
    expect(t).toContain('No public sessions in the last 12 weeks.');
    expect(t).toContain('Hardest –');
  });

  it('a private profile shows the name and one line, nothing else', () => {
    const html = ready(profile({ privateAccount: true, climbing: null }));
    const t = text(html);
    expect(t).toContain('Lena K.');
    expect(t).toContain('This account is private.');
    expect(html).not.toContain('data-pyramid');
    expect(html).not.toContain('data-climber-session');
    for (const s of ['Hardest', 'Recent sessions', 'Grade pyramid']) expect(t).not.toContain(s);
    expect(html).toContain('data-follow');
  });

  it('your own private page shows the climbing and both own lines, no follow', () => {
    const html = ready(profile({ own: true, privateAccount: true, followable: false }));
    const t = text(html);
    expect(t).toContain('This is how others see your profile.');
    expect(t).toContain('Others see only your name.');
    expect(html).toContain('data-pyramid');
    expect(html).not.toContain('data-follow');
    expect(text(ready(profile({ own: true })))).not.toContain('Others see only your name.');
  });

  it('shows Following (pressed) when you follow, and nothing when there is no follow to offer', () => {
    const on = ready(profile({ following: true }));
    expect(on).toMatch(/aria-pressed="true"[^>]*>Following</);
    expect(ready(profile({ followable: false, following: false }))).not.toContain('data-follow');
  });

  it('has no game words', () => {
    const t = text(ready(profile()));
    for (const w of ['XP', 'Level', 'Division', 'Trophies', 'Crew', 'Helix']) expect(t).not.toContain(w);
  });
});

describe('FollowToggle', () => {
  it('reads Follow when not following', () => {
    const html = renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <FollowToggle id="u-lena" following={false} />
      </QueryClientProvider>,
    );
    expect(text(html)).toContain('Follow');
    expect(html).not.toContain('aria-pressed="true"');
  });
});

describe('signedOut', () => {
  it('is true only for a 401', () => {
    expect(signedOut(new ApiError(401, 'failed'))).toBe(true);
    expect(signedOut(new ApiError(500, 'failed'))).toBe(false);
    expect(signedOut(new Error('x'))).toBe(false);
    expect(signedOut(undefined)).toBe(false);
  });
});
