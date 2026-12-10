export const fileNameFrom = (disposition: string | null, fallback: string): string => /filename="([^"]+)"/.exec(disposition ?? '')?.[1] ?? fallback;

export const downloadErrorLine = (err: unknown): string =>
  err instanceof Error && err.message === 'rate_limited' ? 'Too many downloads this hour. Try again later.' : 'Couldn’t download. Try again.';

export const cappedNote = (capped: number | null): string => (capped == null ? '' : `Your file has your first ${capped.toLocaleString('en-US')} climbs.`);
