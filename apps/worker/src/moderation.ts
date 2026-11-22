// Word filter for player-chosen names (display names now, FA names later). Spec §9.
//
// Text is folded first: compatibility forms (fullwidth etc.), accents, Cyrillic/Greek
// look-alikes ("fuсk" with a Cyrillic с), case and common leetspeak all map to plain
// Latin. Then two lists:
// - SUBSTRING: long, unambiguous words, caught anywhere ("F.u_c-k", "bigfuck").
// - TOKEN: everything that hides inside ordinary words ("ass" in "Cassie", "rapist" in
//   "Therapist", "cunt" in "Scunthorpe"), caught only as a whole word, with its common
//   forms listed explicitly. CamelCase is split into words ("BigShit").

const SUBSTRING = [
  'fuck', 'fvck', 'bitch', 'pussy', 'whore', 'nigger', 'nigga', 'faggot', 'retard', 'hitler',
  'molest', 'dildo', 'asshole', 'cocksucker', 'motherf', 'jizz',
];

const TOKEN = new Set([
  'shit', 'shits', 'shitty', 'shithead', 'shithole', 'shitface', 'bullshit',
  'cunt', 'cunts', 'cunty', 'ass', 'asses', 'arse', 'arses', 'fag', 'fags', 'fuk', 'fuq',
  'rape', 'raped', 'rapes', 'rapist', 'sex', 'sexy', 'tit', 'tits', 'titty', 'titties', 'kkk',
  'hoe', 'hoes', 'dick', 'dicks', 'dickhead', 'cock', 'cocks', 'cum', 'cumshot', 'spic',
  'wank', 'wanks', 'wanker', 'dyke', 'anal', 'penis', 'vagina', 'twat', 'slut', 'sluts',
  'slutty', 'porn', 'porno', 'pedo', 'pedos', 'paedo', 'nazi', 'nazis', 'kike', 'chink',
  'tranny', 'bastard', 'bastards',
]);

// Cyrillic and Greek letters that read as Latin ones. Upper and lower case are listed
// separately because they look like different Latin letters (Greek Η is H, η is n).
const CONFUSABLES: Record<string, string> = {
  // Cyrillic upper
  А: 'a', В: 'b', Е: 'e', К: 'k', М: 'm', Н: 'h', О: 'o', Р: 'p', С: 'c', Т: 't', Х: 'x', У: 'y', Ѕ: 's', І: 'i', Ј: 'j',
  // Cyrillic lower
  а: 'a', в: 'b', е: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x', ѕ: 's', і: 'i',
  ј: 'j', ԁ: 'd', һ: 'h', ӏ: 'l', ԛ: 'q', ԝ: 'w', ү: 'y',
  // Greek upper
  Α: 'a', Β: 'b', Ε: 'e', Ζ: 'z', Η: 'h', Ι: 'i', Κ: 'k', Μ: 'm', Ν: 'n', Ο: 'o', Ρ: 'p', Τ: 't', Υ: 'y', Χ: 'x', Ϲ: 'c',
  // Greek lower
  α: 'a', β: 'b', ε: 'e', ι: 'i', κ: 'k', ν: 'v', ο: 'o', ρ: 'p', τ: 't', υ: 'u', χ: 'x', ω: 'w', γ: 'y', ϲ: 'c',
  ς: 's', η: 'n',
};

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', $: 's', '!': 'i' };

const deconfuse = (s: string) =>
  s.replace(/[\p{Script=Greek}\p{Script=Cyrillic}]/gu, (ch) => CONFUSABLES[ch] ?? ch);

// Look-alikes are mapped before NFKD (which turns lunate Ϲ into Σ) and again after it
// (which strips accents off Cyrillic letters).
const fold = (s: string) =>
  deconfuse(deconfuse(s).normalize('NFKD').replace(/\p{M}/gu, ''))
    .replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2') // camelCase → words
    .toLowerCase()
    .replace(/[0-9@$!]/g, (ch) => LEET[ch] ?? ch);

/** Runs of 3+ of a letter, collapsed to one and to two ("shiiit" → shit, "asss" → ass). */
const variants = (w: string) => [w, w.replace(/(.)\1{2,}/g, '$1'), w.replace(/(.)\1{2,}/g, '$1$1')];

/** True when `text` contains no denylisted word. */
export function isClean(text: string): boolean {
  const folded = fold(text);
  const letters = folded.replace(/[^a-z]/g, '');
  if (variants(letters).some((v) => SUBSTRING.some((w) => v.includes(w)))) return false;
  const tokens = folded.split(/[^a-z]+/).filter(Boolean);
  return !tokens.some((t) => variants(t).some((v) => TOKEN.has(v)));
}

/** True when `text` mixes Latin letters with Cyrillic or Greek ones (a homoglyph trick). */
export function mixesScripts(text: string): boolean {
  return /\p{Script=Latin}/u.test(text) && /[\p{Script=Cyrillic}\p{Script=Greek}]/u.test(text);
}
