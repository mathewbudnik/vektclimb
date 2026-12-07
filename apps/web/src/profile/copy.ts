// PROFILE copy as plain sentences. Server titles and tiers arrive upper-case ("SLAB II", "CORE").

/** "SLAB II" -> "Slab II": first word of each part capitalised, roman ranks kept. */
export function sentenceCase(s: string): string {
  return s
    .split(' ')
    .map((w) => (/^[IVX]+$/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()))
    .join(' ');
}

const num = (n: number) => (n >= 1000 ? n.toLocaleString('en-US') : String(n));

/** "Level 7 in Core · 480 XP to level 8" in three runs so the XP can carry a test id. */
export function levelSentence(tier: string, provisional: boolean, level: number, xpToNext: number) {
  const lead = `Level ${level} in ${sentenceCase(tier)}${provisional ? ', provisional' : ''}`;
  if (xpToNext <= 0) return { lead, next: null, rest: '' };
  return { lead: `${lead} · `, next: `${num(xpToNext)} XP`, rest: ` to level ${level + 1}` };
}

/** Earned style titles. "Style" keeps them apart from the card title a climber picks in Crew. */
export function titlesLine(titles: readonly string[]): string {
  return titles.length === 0 ? 'No style titles yet. Slab I comes at 10 sends.' : titles.map(sentenceCase).join(', ');
}

export const sends = (n: number) => `${n} ${n === 1 ? 'send' : 'sends'}`;

/** "27 sends, 30%"; no share until there is a send to share. */
export function sendsLabel(points: number, total: number): string {
  return total > 0 ? `${sends(points)}, ${Math.round((points / total) * 100)}%` : sends(points);
}
