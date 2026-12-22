// GET /api/gyms/:slug only reads the week's bounties; the cron and /league open them (D37a), so a map open writes nothing.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../src/index';
import { fixture, type Fixture } from './sets-fixture';

const ensure = vi.hoisted(() => vi.fn(async () => {}));
vi.mock('../src/bounties', async (orig) => ({ ...(await orig<typeof import('../src/bounties')>()), ensureBounties: ensure }));

let f: Fixture;
beforeEach(() => {
  ensure.mockClear();
  f = fixture();
  const room = { getState: async () => ({ layers: [], asOf: Date.now(), version: 1 }) };
  (f.env as unknown as { GYM_ROOM: unknown }).GYM_ROOM = { idFromName: (n: string) => n, get: () => room };
});

describe('GET /api/gyms/:slug bounties', () => {
  it('opens no bounties at a game-on gym (the cron and /league do)', async () => {
    expect((await app.request('/api/gyms/sst', {}, f.env)).status).toBe(200);
    expect(ensure).not.toHaveBeenCalled();
  });

  it('opens none at a game-off gym', async () => {
    expect((await app.request('/api/gyms/sst', {}, { ...f.env, GAME_OFF_GYMS: 'sst' })).status).toBe(200);
    expect(ensure).not.toHaveBeenCalled();
  });
});
