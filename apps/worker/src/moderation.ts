// Word filter for player-chosen names (display names now, FA names later). Spec §9.
//
// Text is folded first: compatibility forms (fullwidth etc.), accents, Cyrillic/Greek
// look-alikes ("fuсk" with a Cyrillic с), Latin small capitals (ꜰᴜᴄᴋ), case and common
// leetspeak all map to plain a–z. CamelCase is split into words ("BigShit"). Then:
// - NEVER / NAMES_ONLY (roots; comments check NEVER only): caught anywhere inside a word, so compounds count ("shitlord", "pedobear"), with
//   doubled letters collapsed ("fucck", "biitch"). Words are checked one at a time ("Josh Ito"
//   is fine); only runs of 1–2 letter pieces are joined, to each other and to the words beside
//   them ("s h i t", "F.u_c-k", "f uck", "wh ore").
// - EXCEPTION_PARTS: real names and words that contain a root ("Scunthorpe", "Therapist",
//   "Yamashita"). Each match is cut out of the word, then the pieces left are checked, so
//   "torpedos" passes but "torpedofuck" and "shitakeshit" don't.
// - TOKEN: short words that hide inside ordinary words ("ass" in "Cassie", "spic" in
//   "Spicy"), caught only as a whole word, with their common forms listed.

// Slurs, hate and sexual-violence roots: blocked everywhere, comments included.
const NEVER = [
  'nigger', 'nigga', 'faggot', 'retard', 'hitler', 'nazi', 'kkk', 'pedo', 'paedo', 'rapist', 'rapey', 'molest',
];

// Everything else is blocked in names only; ordinary swearing is fine in comments.
const NAMES_ONLY = [
  'shit', 'cunt', 'porn', 'slut', 'twat', 'fuck', 'fvck', 'bitch', 'whore', 'cock', 'dick', 'asshole',
  'assclown', 'asshat', 'tits', 'pussy', 'dildo', 'motherf', 'jizz',
];

export type FilterMode = 'name' | 'comment';

// Prefixes cover plurals and longer forms ("torpedo" → torpedos, "dicker" → Dickerson).
const EXCEPTION_PARTS = new RegExp(
  [
    'shit(?=[ao](?!s))', // Japanese names: Yamashita, Kinoshita, Shitara, Hashitani (not "shitass")
    'shiitake', 'shitake', 'scunthorpe', 'therapist', 'torpedo', 'speedo', 'dicken', 'dickson', 'dickinson',
    'dicker', 'dickey', 'cockburn', 'cockrell', 'hancock', 'hitchcock', 'peacock', 'babcock', 'woodcock',
    'middlesex', 'essex', 'titus', 'stitson', 'petit', 'nigeria', 'assassin', 'classic', 'grape', 'drape',
    'rapeyre', 'nazim', 'nazir', 'nazia', 'slutsky', 'pedone', 'pornic',
  ].join('|'),
  'g',
);

const TOKEN = new Set([
  'ass', 'asses', 'arse', 'arses', 'fag', 'fags', 'fuk', 'fuq', 'rape', 'raped', 'rapes', 'sex',
  'sexy', 'tit', 'titty', 'titties', 'hoe', 'hoes', 'cum', 'cumshot', 'spic', 'wank', 'wanks',
  'wanker', 'dyke', 'anal', 'penis', 'vagina', 'kike', 'chink', 'tranny', 'bastard', 'bastards',
]);

// Slurs and sexual-violence words that are blocked as whole words in comments too (the full TOKEN list isn't:
// "ass" and "sex" are fine in a climbing comment).
const COMMENT_TOKEN = new Set(['fag', 'fags', 'spic', 'kike', 'chink', 'tranny', 'dyke', 'rape', 'raped', 'rapes']);

// Latin small capitals and similar letters that read as plain ones.
const SMALL_CAPS: Record<string, string> = {
  ᴀ: 'a', ʙ: 'b', ᴄ: 'c', ᴅ: 'd', ᴇ: 'e', ꜰ: 'f', ɢ: 'g', ʜ: 'h', ɪ: 'i', ᴊ: 'j', ᴋ: 'k', ʟ: 'l', ᴍ: 'm',
  ɴ: 'n', ᴏ: 'o', ᴘ: 'p', ꞯ: 'q', ʀ: 'r', ꜱ: 's', ᴛ: 't', ᴜ: 'u', ᴠ: 'v', ᴡ: 'w', ʏ: 'y', ᴢ: 'z',
  ı: 'i', ɡ: 'g', ɑ: 'a',
};

// Cyrillic and Greek letters that read as Latin ones. Upper and lower case are listed
// separately because they look like different Latin letters (Greek Η is H, η is n).
const CONFUSABLES: Record<string, string> = {
  // Cyrillic upper
  А: 'a', В: 'b', Е: 'e', К: 'k', М: 'm', Н: 'h', О: 'o', Р: 'p', С: 'c', Т: 't', Х: 'x', У: 'y', Ѕ: 's', І: 'i', Ј: 'j',
  // Cyrillic lower
  а: 'a', в: 'b', е: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x', ѕ: 's', і: 'i',
  ј: 'j', ԁ: 'd', һ: 'h', ӏ: 'l', Ӏ: 'l', ԛ: 'q', ԝ: 'w', ү: 'y',
  // Greek upper
  Α: 'a', Β: 'b', Ε: 'e', Ζ: 'z', Η: 'h', Ι: 'i', Κ: 'k', Μ: 'm', Ν: 'n', Ο: 'o', Ρ: 'p', Τ: 't', Υ: 'y', Χ: 'x', Ϲ: 'c',
  // Greek lower
  α: 'a', β: 'b', ε: 'e', ι: 'i', κ: 'k', ν: 'v', ο: 'o', ρ: 'p', τ: 't', υ: 'u', χ: 'x', ω: 'w', γ: 'y', ϲ: 'c',
  ς: 's', η: 'n',
};

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', $: 's', '!': 'i' };

const deconfuse = (s: string) =>
  s.replace(/[\p{Script=Greek}\p{Script=Cyrillic}\u1D00-\u1D2B\u0131\u0250-\u02AF\uA720-\uA7FF]/gu, (ch) => CONFUSABLES[ch] ?? SMALL_CAPS[ch] ?? ch);

// Look-alikes are mapped before NFKD (which turns lunate Ϲ into Σ) and again after it
// (which strips accents off Cyrillic letters). Invisible format characters (zero-width, soft hyphen, BOM)
// are dropped first. `camel` splits camelCase into words ("BigShit").
const fold = (s: string, camel = true) =>
  deconfuse(deconfuse(s.replace(/\p{Cf}/gu, '')).normalize('NFKD').replace(/\p{M}/gu, ''))
    .replace(camel ? /(\p{Ll})(\p{Lu})/gu : /$^/g, '$1 $2') // camelCase → words
    .toLowerCase()
    .replace(/[0-9@$!]/g, (ch) => LEET[ch] ?? ch);

const collapse = (w: string, min: number, to: string) => w.replace(new RegExp(`(.)\\1{${min - 1},}`, 'g'), to);

/** Spellings to test: as typed, runs of 3+ collapsed to one and to two, every run collapsed. */
const variants = (w: string) => [w, collapse(w, 3, '$1'), collapse(w, 3, '$1$1'), collapse(w, 2, '$1')];

/** A root matches as typed, or, if it has no doubled letter itself, in the fully collapsed form. */
const hasRoot = (letters: string, roots: string[]) =>
  roots.some((r) => {
    const [v0, v1, v2, v3] = variants(letters);
    return [v0, v1, v2].some((v) => v!.includes(r)) || (collapse(r, 2, '$1') === r && v3!.includes(r));
  });

/** A word split around its exception parts; the first/last piece is '' when an exception sits at that edge. */
const cutExceptions = (w: string) => w.replace(EXCEPTION_PARTS, ' ').split(' ');

/**
 * Words to check for roots: each word, plus each run of 1–2 letter pieces joined, on its own and
 * with the edge of the word on either side ("s h i t", "f uck", "wh ore", "bi tch"). Only the part of
 * a neighbour outside its exception parts joins, so "Kinoshita S" doesn't become "shitas".
 */
function rootCandidates(tokens: string[]): string[] {
  const out = [...tokens];
  for (let i = 0; i < tokens.length; ) {
    let j = i;
    while (j < tokens.length && tokens[j]!.length <= 2) j++;
    if (j === i) {
      i++;
      continue;
    }
    const run = tokens.slice(i, j).join('');
    const before = i > 0 ? cutExceptions(tokens[i - 1]!).at(-1)! : '';
    const after = j < tokens.length ? cutExceptions(tokens[j]!)[0]! : '';
    out.push(run, before + run, run + after, before + run + after);
    i = j;
  }
  return out;
}

// What a hidden player or crew reads as (names.ts). A name that copies them would look private and hide its
// "…" menu, so nobody could block or report it. Matched after folding, with spaces and punctuation dropped.
const RESERVED = new Set(['aclimber', 'acrew']);

const lettersOf = (tokens: string[]) => tokens.join('');

/** True when `text` contains no denylisted word. 'comment' mode checks only the NEVER list; names also refuse RESERVED. */
export function isClean(text: string, mode: FilterMode = 'name'): boolean {
  const split = (t: string) => t.split(/[^a-z]+/).filter(Boolean);
  const tokens = split(fold(text));
  if (mode === 'name' && RESERVED.has(tokens.join(''))) return false;
  const roots = mode === 'name' ? [...NEVER, ...NAMES_ONLY] : NEVER;
  const rootHit = (ts: string[]) =>
    rootCandidates(ts)
      .flatMap((w) => w.replace(EXCEPTION_PARTS, ' ').split(' ').filter(Boolean))
      .some((w) => hasRoot(w, roots));
  if (rootHit(tokens)) return false;
  if (mode === 'name') return !tokens.some((t) => variants(t).some((v) => TOKEN.has(v)));
  // Comments: also look at the text without the camelCase split ("nigGer"), at each word with its punctuation
  // removed ("nig.ger", "fag-got"; a real space still separates words), and at a few whole-word slurs.
  const flat = split(fold(text, false));
  if (rootHit(flat)) return false;
  const words = text.split(/\s+/).filter(Boolean);
  for (const camel of [true, false]) {
    if (words.some((w) => rootHit([lettersOf(split(fold(w, camel)))]))) return false;
  }
  return ![tokens, flat].some((ts) => ts.some((t) => variants(t).some((v) => COMMENT_TOKEN.has(v))));
}

/** True when `text` mixes Latin letters with Cyrillic or Greek ones (a homoglyph trick). */
export function mixesScripts(text: string): boolean {
  return /\p{Script=Latin}/u.test(text) && /[\p{Script=Cyrillic}\p{Script=Greek}]/u.test(text);
}
