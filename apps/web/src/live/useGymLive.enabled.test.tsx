import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

// Static markup runs no effects, so run them inline: that is enough to see whether the hook reaches for the network.
vi.mock('react', async (orig) => ({ ...(await orig<typeof import('react')>()), useEffect: (fn: () => void) => void fn() }));

const { useGymLive } = await import('./useGymLive');

const Probe = ({ enabled }: { enabled?: boolean }) => {
  useGymLive('sst', { enabled });
  return null;
};

describe('useGymLive enabled', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('opens no socket and fetches no state while disabled', () => {
    const fetchMock = vi.fn(() => new Promise(() => {}));
    const socket = vi.fn(() => ({ close: vi.fn() }));
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('WebSocket', socket);
    vi.stubGlobal('location', { protocol: 'https:', host: 'x.test' });
    renderToStaticMarkup(<Probe enabled={false} />);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(socket).not.toHaveBeenCalled();
  });

  it('fetches state and opens the socket by default', () => {
    const fetchMock = vi.fn(() => new Promise(() => {}));
    const socket = vi.fn(() => ({ close: vi.fn() }));
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('WebSocket', socket);
    vi.stubGlobal('location', { protocol: 'https:', host: 'x.test' });
    renderToStaticMarkup(<Probe />);
    expect(fetchMock).toHaveBeenCalled();
    expect(socket).toHaveBeenCalled();
  });
});
