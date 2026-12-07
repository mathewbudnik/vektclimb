// Climbed together: sessions at one gym on one day whose spans overlap or sit close join into one card.
import type { SessionCard, TogetherCard } from '@vekt/shared';

const GAP_MS = 30 * 60_000;

const togetherCard = (group: SessionCard[]): TogetherCard => {
  const ids = group.map((s) => s.id).sort();
  const first = group[0]!;
  return {
    id: `together:${first.gym}:${first.day}:${ids.join(',')}`,
    type: 'together',
    at: Math.max(...group.map((s) => s.end)),
    gym: first.gym,
    day: first.day,
    start: first.start,
    end: Math.max(...group.map((s) => s.end)),
    people: group.map((s) => ({ person: s.person, sessionId: s.id, sends: s.sends, hardest: s.hardest, piecesTaken: s.piecesTaken, reactions: s.reactions })),
    pieceNames: [...new Set(group.flatMap((s) => s.pieceNames))],
  };
};

/**
 * Joins sessions that overlap, or start within 30 minutes of the latest end so far, into one together card (chained).
 * Private sessions are never joined and never named in a card. Input must already be visible to the viewer.
 * A group of one stays its session card.
 */
export function mergeTogether(cards: SessionCard[], _viewerId: string): (SessionCard | TogetherCard)[] {
  const out: (SessionCard | TogetherCard)[] = cards.filter((c) => c.private);
  const byDay = new Map<string, SessionCard[]>();
  for (const card of cards) {
    if (card.private) continue;
    const key = `${card.gym}|${card.day}`;
    byDay.set(key, [...(byDay.get(key) ?? []), card]);
  }
  for (const sessions of byDay.values()) {
    const sorted = sessions.sort((a, b) => a.start - b.start || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    let group: SessionCard[] = [];
    let end = -Infinity;
    const flush = () => {
      if (group.length === 1) out.push(group[0]!);
      else if (group.length > 1) out.push(togetherCard(group));
    };
    for (const s of sorted) {
      if (group.length > 0 && s.start - end > GAP_MS) {
        flush();
        group = [];
      }
      group.push(s);
      end = group.length === 1 ? s.end : Math.max(end, s.end);
    }
    flush();
  }
  return out;
}
