import { describe, expect, it, vi } from 'vitest';
import { makeNativeGeolocation, type GeoPlugin } from './geo';

const POS = {
  timestamp: 1234,
  coords: { latitude: 29.76, longitude: -95.36, accuracy: 12, altitude: 5, altitudeAccuracy: 3, heading: 90, speed: 1 },
};

const fake = (location: string, over: Partial<GeoPlugin> = {}) => {
  const calls: string[] = [];
  const plugin: GeoPlugin = {
    checkPermissions: vi.fn(async () => {
      calls.push('check');
      return { location } as never;
    }),
    requestPermissions: vi.fn(async () => {
      calls.push('request');
      return { location: 'granted' } as never;
    }),
    getCurrentPosition: vi.fn(async () => {
      calls.push('get');
      return POS as never;
    }),
    watchPosition: vi.fn(async () => 'cb-1'),
    clearWatch: vi.fn(async () => {}),
    ...over,
  };
  return { plugin, calls };
};

const getPos = (g: ReturnType<typeof makeNativeGeolocation>, options?: PositionOptions) =>
  new Promise<{ ok?: GeolocationPosition; err?: GeolocationPositionError }>((resolve) => {
    g.geolocation.getCurrentPosition((ok) => resolve({ ok }), (err) => resolve({ err }), options);
  });

describe('getCurrentPosition', () => {
  it('maps coords and passes options through when granted', async () => {
    const { plugin, calls } = fake('granted');
    const g = makeNativeGeolocation(plugin);
    const { ok } = await getPos(g, { enableHighAccuracy: true, timeout: 4000, maximumAge: 30_000 });
    expect(ok).toEqual({ coords: POS.coords, timestamp: 1234 });
    expect(plugin.getCurrentPosition).toHaveBeenCalledWith({ enableHighAccuracy: true, timeout: 4000, maximumAge: 30_000 });
    expect(calls).toEqual(['check', 'get']);
  });

  it('asks first when the permission is prompt', async () => {
    for (const loc of ['prompt', 'prompt-with-rationale']) {
      const { plugin, calls } = fake(loc);
      const { ok } = await getPos(makeNativeGeolocation(plugin));
      expect(ok).toBeDefined();
      expect(calls).toEqual(['check', 'request', 'get']);
      expect(plugin.requestPermissions).toHaveBeenCalledWith({ permissions: ['location'] });
    }
  });

  it('reports code 1 when denied, without reading a position', async () => {
    const { plugin } = fake('denied');
    const { err } = await getPos(makeNativeGeolocation(plugin));
    expect(err?.code).toBe(1);
    expect(err?.PERMISSION_DENIED).toBe(1);
    expect(plugin.getCurrentPosition).not.toHaveBeenCalled();
  });

  it('reports code 1 when the prompt is answered with a no', async () => {
    const { plugin } = fake('prompt', { requestPermissions: vi.fn(async () => ({ location: 'denied' }) as never) });
    const { err } = await getPos(makeNativeGeolocation(plugin));
    expect(err?.code).toBe(1);
    expect(plugin.getCurrentPosition).not.toHaveBeenCalled();
  });

  it('reports code 3 on a timeout and 2 on other failures', async () => {
    const timeout = fake('granted', { getCurrentPosition: vi.fn(async () => Promise.reject(new Error('Timeout expired'))) });
    expect((await getPos(makeNativeGeolocation(timeout.plugin))).err?.code).toBe(3);
    const other = fake('granted', { getCurrentPosition: vi.fn(async () => Promise.reject(new Error('Location unavailable'))) });
    const { err } = await getPos(makeNativeGeolocation(other.plugin));
    expect(err?.code).toBe(2);
    expect(err?.POSITION_UNAVAILABLE).toBe(2);
    expect(err?.TIMEOUT).toBe(3);
  });

  it('never throws synchronously, even with no error callback', () => {
    const { plugin } = fake('granted', { checkPermissions: vi.fn(() => {
      throw new Error('boom');
    }) });
    const g = makeNativeGeolocation(plugin);
    expect(() => g.geolocation.getCurrentPosition(() => {})).not.toThrow();
  });
});

describe('queryGeolocation', () => {
  it('maps granted, denied and prompt, and never requests', async () => {
    for (const [loc, state] of [['granted', 'granted'], ['denied', 'denied'], ['prompt', 'prompt'], ['prompt-with-rationale', 'prompt']] as const) {
      const { plugin } = fake(loc);
      const s = await makeNativeGeolocation(plugin).queryGeolocation();
      expect(s.state).toBe(state);
      expect(s.name).toBe('geolocation');
      expect(plugin.requestPermissions).not.toHaveBeenCalled();
    }
  });

  it('answers prompt when the check throws', async () => {
    const { plugin } = fake('granted', { checkPermissions: vi.fn(async () => Promise.reject(new Error('x'))) });
    expect((await makeNativeGeolocation(plugin).queryGeolocation()).state).toBe('prompt');
    expect(plugin.requestPermissions).not.toHaveBeenCalled();
  });
});

describe('watchPosition / clearWatch', () => {
  it('maps numeric ids to the plugin callback ids', async () => {
    const { plugin } = fake('granted');
    const g = makeNativeGeolocation(plugin);
    const success = vi.fn();
    const id = g.geolocation.watchPosition(success);
    expect(typeof id).toBe('number');
    await vi.waitFor(() => expect(plugin.watchPosition).toHaveBeenCalled());
    const cb = (plugin.watchPosition as ReturnType<typeof vi.fn>).mock.calls[0]![1];
    cb(POS, undefined);
    expect(success).toHaveBeenCalledWith({ coords: POS.coords, timestamp: 1234 });
    g.geolocation.clearWatch(id);
    await vi.waitFor(() => expect(plugin.clearWatch).toHaveBeenCalledWith({ id: 'cb-1' }));
  });

  it('gives distinct ids and clears a watch cleared before it started', async () => {
    const { plugin } = fake('granted');
    const g = makeNativeGeolocation(plugin);
    const a = g.geolocation.watchPosition(() => {});
    const b = g.geolocation.watchPosition(() => {});
    expect(a).not.toBe(b);
    g.geolocation.clearWatch(a);
    await vi.waitFor(() => expect(plugin.clearWatch).toHaveBeenCalledWith({ id: 'cb-1' }));
  });
});

const coded = (code: string, message = 'x') => Object.assign(new Error(message), { code });

describe('error classification', () => {
  it.each([
    ['OS-PLUG-GLOC-0003', 'anything', 1],
    ['OS-PLUG-GLOC-0008', 'Application use was restricted.', 1],
    ['OS-PLUG-GLOC-0010', 'whatever', 3],
    ['OS-PLUG-GLOC-0007', 'Location services are not enabled.', 2],
    ['OS-PLUG-GLOC-0002', 'denied timeout', 2],
  ])('plugin code %s wins over the message (%s) -> %i', async (code, message, expected) => {
    const { plugin } = fake('granted', { getCurrentPosition: vi.fn(async () => Promise.reject(coded(code, message))) });
    expect((await getPos(makeNativeGeolocation(plugin))).err?.code).toBe(expected);
  });

  it('falls back to message text when there is no plugin code', async () => {
    const denied = fake('granted', { getCurrentPosition: vi.fn(async () => Promise.reject(new Error('Permission denied'))) });
    expect((await getPos(makeNativeGeolocation(denied.plugin))).err?.code).toBe(1);
    const slow = fake('granted', { getCurrentPosition: vi.fn(async () => Promise.reject(new Error('Could not obtain location in time. Try with a higher timeout.'))) });
    expect((await getPos(makeNativeGeolocation(slow.plugin))).err?.code).toBe(3);
  });
});

describe('independent watches', () => {
  it('an error on one watch leaves the other mapped and clearable', async () => {
    let n = 0;
    const cbs: Array<(p: unknown, e?: unknown) => void> = [];
    const { plugin } = fake('granted', {
      watchPosition: vi.fn(async (_o, cb) => {
        cbs.push(cb as never);
        return `cb-${++n}`;
      }) as never,
    });
    const g = makeNativeGeolocation(plugin);
    const okA = vi.fn();
    const errA = vi.fn();
    const okB = vi.fn();
    const errB = vi.fn();
    const a = g.geolocation.watchPosition(okA, errA);
    const b = g.geolocation.watchPosition(okB, errB);
    await vi.waitFor(() => expect(cbs).toHaveLength(2));
    cbs[0]!(null, coded('OS-PLUG-GLOC-0010'));
    expect(errA).toHaveBeenCalledWith(expect.objectContaining({ code: 3 }));
    expect(errB).not.toHaveBeenCalled();
    cbs[1]!(POS);
    expect(okB).toHaveBeenCalledTimes(1);
    g.geolocation.clearWatch(b);
    await vi.waitFor(() => expect(plugin.clearWatch).toHaveBeenCalledWith({ id: 'cb-2' }));
    expect(plugin.clearWatch).not.toHaveBeenCalledWith({ id: 'cb-1' });
    g.geolocation.clearWatch(a);
    await vi.waitFor(() => expect(plugin.clearWatch).toHaveBeenCalledWith({ id: 'cb-1' }));
  });
});
