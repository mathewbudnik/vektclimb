import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

// Static markup runs no effects, so run them inline: that is enough to see whether the provider tries to check in.
vi.mock('react', async (orig) => {
  const react = await orig<typeof import('react')>();
  return {
    ...react,
    useEffect: (fn: () => void) => {
      const ran = react.useRef(false);
      if (!ran.current) {
        ran.current = true;
        fn();
      }
    },
  };
});

let mockGameOn = true;
vi.mock('../gym/useGameOn', () => ({ useGameOn: () => mockGameOn }));
vi.mock('../gym/GymContext', () => ({ useGym: () => ({ slug: 'sst', info: { name: 'Silver Street' } }) }));
vi.mock('../session', () => ({ useMe: () => ({ data: { id: 'u1', profileComplete: true } }) }));
const getFix = vi.fn(async () => null);
vi.mock('./useLogQueue', () => ({ getFix: () => getFix() }));

const { CheckInProvider } = await import('./CheckInStatus');

const flush = () => new Promise((r) => setTimeout(r, 0));
const mount = async () => {
  vi.stubGlobal('navigator', { geolocation: {}, permissions: { query: async () => ({ state: 'granted' }) } });
  vi.stubGlobal('document', { addEventListener: () => {}, removeEventListener: () => {}, visibilityState: 'visible' });
  vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
  renderToStaticMarkup(<CheckInProvider>{null}</CheckInProvider>);
  await flush();
};

describe('CheckInProvider', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    getFix.mockClear();
  });

  it('game off: does not try to check in on its own', async () => {
    mockGameOn = false;
    await mount();
    expect(getFix).not.toHaveBeenCalled();
  });

  it('game on: checks in on its own when location is already allowed', async () => {
    mockGameOn = true;
    await mount();
    expect(getFix).toHaveBeenCalled();
  });
});
