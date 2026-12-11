// Test fixtures for the problem page's social side. Not shipped.
import type { SprayComment, SprayLog, SpraySocial } from '@vekt/shared';

export const CID = '00000000-0000-4000-8000-000000000001';
export const logOf = (over: Partial<SprayLog> = {}): SprayLog => ({ id: 'l1', clientId: CID, result: 'send', tries: null, day: '2026-12-09', at: Date.UTC(2026, 11, 9, 18), note: null, ...over });
export const socialOf = (you: Partial<SpraySocial['you']> = {}, rest: Partial<SpraySocial> = {}): SpraySocial => ({
  you: { logs: [], sent: false, flashed: false, liked: false, vote: null, canVote: false, ...you },
  sends: 12,
  likes: 4,
  comments: 2,
  crowd: { grade: null, votes: 0, spread: null },
  history: [{ grade: 4, at: Date.UTC(2026, 11, 3, 18) }],
  ...rest,
});
export const commentOf = (over: Partial<SprayComment> = {}): SprayComment => ({ id: 'c1', author: { userId: 'u9', name: 'Sam' }, body: 'Nice beta on the left.', at: Date.UTC(2026, 11, 9, 18), editedAt: null, own: false, ...over });
