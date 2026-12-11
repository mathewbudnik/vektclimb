// Test fixtures for the problem list: a card, a hold set and a page. Not shipped.
import type { Pt, SprayProblemCard } from '@vekt/shared';

export const PHOTO = { width: 2000, height: 1500 };
const sq = (n: number): Pt[] => [[0.05 + n * 0.08, 0.2], [0.1 + n * 0.08, 0.2], [0.1 + n * 0.08, 0.25], [0.05 + n * 0.08, 0.25]];
export const holdMap = (n = 8): Map<string, Pt[]> => new Map(Array.from({ length: n }, (_, i) => [`h${i}`, sq(i)] as const));

export const card = (over: Partial<SprayProblemCard> = {}): SprayProblemCard => ({
  id: 'a1',
  name: 'Quiet Otter',
  grade: 4,
  footRule: { key: 'marked', text: null },
  tags: [],
  status: 'published',
  hidden: false,
  own: false,
  setter: { userId: 'u9', name: 'Sam' },
  publishedAt: new Date(2026, 11, 2).getTime(),
  updatedAt: new Date(2026, 11, 2).getTime(),
  holds: 'sh0,sh1,hh2,hh3,fh4,th5',
  gone: 0,
  sends: 0,
  likes: 0,
  sent: false,
  liked: false,
  benchmark: false,
  ...over,
});
