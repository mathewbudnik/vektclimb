import { afterEach, describe, expect, it, vi } from 'vitest';

// The territory-game switch: VITE_TERRITORY alone turns it on (the staging build). The live and app builds leave it off.
const load = async () => {
  vi.resetModules();
  return (await import('./territoryGame')).TERRITORY_GAME;
};

afterEach(() => vi.unstubAllEnvs());

describe('TERRITORY_GAME', () => {
  it('is off in a build without VITE_TERRITORY', async () => {
    vi.stubEnv('VITE_TERRITORY', '');
    expect(await load()).toBe(false);
  });
  it('is on from VITE_TERRITORY=1', async () => {
    vi.stubEnv('VITE_TERRITORY', '1');
    expect(await load()).toBe(true);
  });
});
