// The Apple Health switch and what was written, kept on the phone only (never sent to the worker).
import { EMPTY_LEDGER, type Ledger } from './rules';

const KEY = 'vekt.health';

export const readLedger = async (): Promise<Ledger> => {
  try {
    const { Preferences } = await import('@capacitor/preferences');
    const raw = (await Preferences.get({ key: KEY })).value;
    return raw ? { ...EMPTY_LEDGER, ...(JSON.parse(raw) as Partial<Ledger>) } : EMPTY_LEDGER;
  } catch {
    return EMPTY_LEDGER;
  }
};

export const writeLedger = async (l: Ledger): Promise<void> => {
  const { Preferences } = await import('@capacitor/preferences');
  await Preferences.set({ key: KEY, value: JSON.stringify(l) });
};
