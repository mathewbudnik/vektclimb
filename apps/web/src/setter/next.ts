// A setter page asked for while signed out: kept in /setter?next= so sign-in returns there. Only a page of the setter
// app on this site is kept, so the link can't send anyone elsewhere.
export const safeNext = (v: unknown): string | undefined =>
  typeof v === 'string' && v.startsWith('/setter/') && !v.includes('//') && !v.includes('\\') && !v.includes('..') ? v : undefined;
