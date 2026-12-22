import { QueryClient } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const signOut = vi.fn(async () => {});
vi.mock('../session', () => ({ ME_KEY: ['me'], signOut: () => signOut(), useRefreshMe: () => async () => {} }));
vi.mock('../gym/GymContext', () => ({ useGym: () => ({ slug: 'sst' }) }));
vi.mock('@tanstack/react-router', () => ({ useRouter: () => ({ navigate: async () => {} }) }));
vi.mock('@tanstack/react-query', async (orig) => ({ ...(await orig<object>()), useQueryClient: () => new QueryClient() }));

const { signOutAndForget, SignOutText } = await import('./signOut');
const { ACCOUNT_EMAIL_KEY } = await import('./hooks');

describe('signOutAndForget', () => {
  it('signs out, asks who is signed in, then forgets the account email', async () => {
    const qc = new QueryClient();
    qc.setQueryData(ACCOUNT_EMAIL_KEY, 'a@b.co');
    const refresh = vi.fn(async () => {});
    expect(await signOutAndForget(qc, refresh, 'sst')).toBe(true);
    expect(signOut).toHaveBeenCalledOnce();
    expect(refresh).toHaveBeenCalledOnce();
    expect(qc.getQueryData(ACCOUNT_EMAIL_KEY)).toBeUndefined();
  });

  it('a sign-out that failed and left the player signed in keeps the email', async () => {
    const qc = new QueryClient();
    qc.setQueryData(ACCOUNT_EMAIL_KEY, 'a@b.co');
    qc.setQueryData(['me', 'sst'], { id: 'u1' });
    signOut.mockRejectedValueOnce(new Error('500'));
    expect(await signOutAndForget(qc, async () => {}, 'sst')).toBe(false);
    expect(qc.getQueryData(ACCOUNT_EMAIL_KEY)).toBe('a@b.co');
  });
});

describe('SignOutText', () => {
  it('is a quiet text button, not a pill', () => {
    const html = renderToStaticMarkup(<SignOutText />);
    expect(html).toContain('data-sign-out');
    expect(html).toContain('Sign out');
    expect(html).toContain('min-h-11');
    expect(html).not.toContain('rounded-full');
  });
});
