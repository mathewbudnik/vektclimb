import type { GeolocationPlugin as GeoPluginApi } from '@capacitor/geolocation';

// The slice of @capacitor/geolocation we use. Type-only import: the plugin itself is loaded dynamically in shim.ts.
export type GeoPlugin = Pick<
  GeoPluginApi,
  'checkPermissions' | 'requestPermissions' | 'getCurrentPosition' | 'watchPosition' | 'clearWatch'
>;

type PluginPosition = Awaited<ReturnType<GeoPlugin['getCurrentPosition']>>;

const PERMISSION_DENIED = 1;
const POSITION_UNAVAILABLE = 2;
const TIMEOUT = 3;

const toPosition = (p: PluginPosition): GeolocationPosition =>
  ({
    coords: {
      latitude: p.coords.latitude,
      longitude: p.coords.longitude,
      accuracy: p.coords.accuracy,
      altitude: p.coords.altitude ?? null,
      altitudeAccuracy: p.coords.altitudeAccuracy ?? null,
      heading: p.coords.heading ?? null,
      speed: p.coords.speed ?? null,
    },
    timestamp: p.timestamp,
  }) as unknown as GeolocationPosition;

const toError = (code: number, message: string): GeolocationPositionError =>
  ({ code, message, PERMISSION_DENIED, POSITION_UNAVAILABLE, TIMEOUT }) as GeolocationPositionError;

const errorMessage = (e: unknown): string => (e instanceof Error ? e.message : String((e as { message?: unknown })?.message ?? e));

// The iOS plugin rejects with a stable `code`; message text is only the fallback.
const CODE_TO_GEO: Record<string, number> = {
  'OS-PLUG-GLOC-0003': PERMISSION_DENIED,
  'OS-PLUG-GLOC-0008': PERMISSION_DENIED,
  'OS-PLUG-GLOC-0010': TIMEOUT,
  'OS-PLUG-GLOC-0007': POSITION_UNAVAILABLE,
};

const classify = (e: unknown): GeolocationPositionError => {
  const message = errorMessage(e);
  const pluginCode = (e as { code?: unknown } | null)?.code;
  const mapped = typeof pluginCode === 'string' ? CODE_TO_GEO[pluginCode] : undefined;
  if (mapped) return toError(mapped, message);
  if (typeof pluginCode === 'string' && pluginCode.startsWith('OS-PLUG-GLOC-')) return toError(POSITION_UNAVAILABLE, message);
  if (/timeout|timed out/i.test(message)) return toError(TIMEOUT, message);
  if (/denied|not authorized|permission/i.test(message)) return toError(PERMISSION_DENIED, message);
  return toError(POSITION_UNAVAILABLE, message);
};

export function makeNativeGeolocation(plugin: GeoPlugin): {
  geolocation: Geolocation;
  queryGeolocation(): Promise<PermissionStatus>;
} {
  // The native sheet owns the prompt; a plain location check never raises one.
  const ensurePermission = async (): Promise<boolean> => {
    let { location } = await plugin.checkPermissions();
    if (location === 'prompt' || location === 'prompt-with-rationale') {
      ({ location } = await plugin.requestPermissions({ permissions: ['location'] }));
    }
    return location === 'granted';
  };

  const getCurrentPosition: Geolocation['getCurrentPosition'] = (success, error, options) => {
    void (async () => {
      try {
        if (!(await ensurePermission())) {
          error?.(toError(PERMISSION_DENIED, 'User denied Geolocation'));
          return;
        }
        const p = await plugin.getCurrentPosition({
          enableHighAccuracy: options?.enableHighAccuracy,
          timeout: options?.timeout,
          maximumAge: options?.maximumAge,
        });
        success(toPosition(p));
      } catch (e) {
        error?.(classify(e));
      }
    })();
  };

  let nextId = 1;
  const watches = new Map<number, string | null>();
  const cleared = new Set<number>();

  const watchPosition: Geolocation['watchPosition'] = (success, error, options) => {
    const id = nextId++;
    watches.set(id, null);
    void (async () => {
      try {
        if (!(await ensurePermission())) {
          watches.delete(id);
          cleared.delete(id);
          error?.(toError(PERMISSION_DENIED, 'User denied Geolocation'));
          return;
        }
        const callbackId = await plugin.watchPosition(
          { enableHighAccuracy: options?.enableHighAccuracy, timeout: options?.timeout, maximumAge: options?.maximumAge },
          (p, err) => {
            if (p) success(toPosition(p));
            else if (err) error?.(classify(err));
          },
        );
        if (cleared.delete(id)) void plugin.clearWatch({ id: callbackId }).catch(() => {});
        else watches.set(id, callbackId);
      } catch (e) {
        watches.delete(id);
        cleared.delete(id);
        error?.(classify(e));
      }
    })();
    return id;
  };

  const clearWatch: Geolocation['clearWatch'] = (id) => {
    if (!watches.has(id)) return;
    const callbackId = watches.get(id);
    watches.delete(id);
    if (callbackId) void plugin.clearWatch({ id: callbackId }).catch(() => {});
    else cleared.add(id); // still starting; clear it as soon as the plugin hands back its id
  };

  const queryGeolocation = async (): Promise<PermissionStatus> => {
    let state: PermissionState = 'prompt';
    try {
      const { location } = await plugin.checkPermissions();
      if (location === 'granted') state = 'granted';
      else if (location === 'denied') state = 'denied';
    } catch {
      // unknown: say prompt
    }
    return {
      state,
      name: 'geolocation',
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent: () => false,
    } as unknown as PermissionStatus;
  };

  return { geolocation: { getCurrentPosition, watchPosition, clearWatch } as Geolocation, queryGeolocation };
}
