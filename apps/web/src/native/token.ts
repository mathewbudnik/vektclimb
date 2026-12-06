const KEY = 'vekt.authToken';

let current: string | null = null;

export const getToken = (): string | null => current;

export const loadToken = async (): Promise<void> => {
  try {
    const { Preferences } = await import('@capacitor/preferences');
    current = (await Preferences.get({ key: KEY })).value ?? null;
  } catch {
    current = null;
  }
};

export const setToken = async (t: string | null): Promise<void> => {
  current = t;
  try {
    const { Preferences } = await import('@capacitor/preferences');
    if (t === null) await Preferences.remove({ key: KEY });
    else await Preferences.set({ key: KEY, value: t });
  } catch {
    // memory copy still works for this launch
  }
};
