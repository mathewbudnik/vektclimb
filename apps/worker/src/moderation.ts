// Word filter for player-chosen names (display names now, FA names later). Spec §9.
// A small built-in denylist, matched after folding case, common leetspeak and separators,
// so "F.u_c-k" and "fvck" are caught. Words that hide inside ordinary names ("ass" in
// "Cassie", "dick" in "Dickson", "cock" in "Hancock") match only as a whole token.

const SUBSTRING = [
  'fuck', 'fvck', 'shit', 'cunt', 'bitch', 'bastard', 'pussy', 'whore', 'slut', 'twat', 'nigga',
  'nigger', 'faggot', 'retard', 'rapist', 'nazi', 'hitler', 'kike', 'chink', 'tranny', 'porn',
  'molest', 'pedo', 'paedo', 'jizz', 'dildo', 'asshole',
];
const TOKEN = [
  'ass', 'arse', 'fag', 'fuk', 'rape', 'sex', 'tit', 'tits', 'kkk', 'hoe', 'nig', 'dick', 'cock',
  'cum', 'spic', 'wank', 'dyke', 'anal', 'penis', 'vagina',
];

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', $: 's', '!': 'i' };

const fold = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[0-9@$!]/g, (ch) => LEET[ch] ?? ch);

/** True when `text` contains no denylisted word. */
export function isClean(text: string): boolean {
  const folded = fold(text);
  const squashed = folded.replace(/[^a-z]/g, '').replace(/(.)\1+/g, '$1');
  const raw = folded.replace(/[^a-z]/g, '');
  if (SUBSTRING.some((w) => raw.includes(w) || squashed.includes(w.replace(/(.)\1+/g, '$1')))) return false;
  const tokens = folded.split(/[^a-z]+/).filter(Boolean);
  return !tokens.some((t) => TOKEN.includes(t));
}
