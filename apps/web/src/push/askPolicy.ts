// When to ask for push after a log: once, or once more a week after one Not now. Storage can be
// blocked (private windows, cleared site data), so every access is wrapped.

export type AskRecord = { notNow: number; lastAt: number; done: boolean };

const ASK_KEY = 'vekt.pushAsk';
const WAIT_MS = 7 * 24 * 3_600_000;
const EMPTY: AskRecord = { notNow: 0, lastAt: 0, done: false };

export function readAsk(): AskRecord {
  try {
    const raw = JSON.parse(localStorage.getItem(ASK_KEY) ?? 'null') as Partial<AskRecord> | null;
    if (!raw || typeof raw !== 'object') return { ...EMPTY };
    return {
      notNow: Number.isInteger(raw.notNow) && raw.notNow! > 0 ? raw.notNow! : 0,
      lastAt: typeof raw.lastAt === 'number' && Number.isFinite(raw.lastAt) ? raw.lastAt : 0,
      done: raw.done === true,
    };
  } catch {
    return { ...EMPTY };
  }
}

function writeAsk(rec: AskRecord): void {
  try {
    localStorage.setItem(ASK_KEY, JSON.stringify(rec));
  } catch {
    // Not remembered; the ask may come once more.
  }
}

export function shouldAsk(rec: AskRecord, now: number): boolean {
  if (rec.done || rec.notNow >= 2) return false;
  if (rec.notNow === 1) return now - rec.lastAt >= WAIT_MS;
  return true;
}

export function recordNotNow(now: number): void {
  const rec = readAsk();
  writeAsk({ ...rec, notNow: rec.notNow + 1, lastAt: now });
}

export function recordDone(): void {
  writeAsk({ ...readAsk(), done: true });
}
