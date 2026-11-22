import { describe, expect, it } from 'vitest';
import { isClean, mixesScripts } from '../src/moderation';

describe('isClean', () => {
  it.each([
    'fuck', 'F.u_c-k', 'fvck', 'sh1t', 'Big Shiiit', 'ASS', 'fag 99', 'B!TCH', 'n4zi', 'shithead', 'BigShit', 'Asss',
    // Cyrillic / Greek confusables
    'fuсk', 'fυck', 'ѕhit', 'ΒΙΤϹΗ', 'сunt',
    // doubled letters
    'fucck', 'biitch', 'whoore', 'shitt', 'cuntt', 'sh1tt',
    // compounds
    'xshitx', 'shitlord', 'shitposter', 'cuntface', 'pedophile', 'pedobear', 'pornstar', 'pornhub', 'nazikiller',
    'slutbag', 'twatwaffle', 'assclown', 'dickface', 'cockface', 'tits4u', 'KKKlan', 'rapey',
    // Latin small capitals
    'ꜰuck', 'ꜰᴜᴄᴋ',
    // split into 1–2 letter pieces
    's h i t', 'sh it', 'f u c k', 'c-u-n-t',
    // look-alike exceptions don't hide a root next to them
    'shitass', 'shitakeshit', 'torpedofuck',
  ])('blocks %s', (s) => {
    expect(isClean(s)).toBe(false);
  });

  it.each([
    'Cassie', 'Dickson', 'Hancock', 'Nigel', 'Scott', 'Spicer', 'Cumberland', 'Moss.Back_1', 'Ana', 'Fagan',
    'Nigeria', 'Therapist', 'Torpedo', 'Scunthorpe', 'Shitake', 'Spicy', 'Niger', 'As', 'Assam', 'Анна', 'Σοφία',
    // exceptions: whole words that contain a root
    'Shiitake', 'Dickens', 'Cockburn', 'Middlesex', 'Essex', 'Titus', 'Assassin', 'Classic', 'Grape', 'Drape',
    'Climb Scunthorpe', 'Hitchcock', 'Peacock', 'Dickinson', 'Nazim',
    // roots across a space
    'Josh Ito', 'Tina Zimmer', 'Gina Zito', 'Dan Azi', 'Sushi Time',
    // roots inside real names
    'Yamashita', 'Kinoshita', 'Matsushita', 'Morishita', 'Shitara', 'Hashitani', 'Dickerson', 'Dickey', 'Cockrell',
    'Slutsky', 'Pedone', 'Stitson', 'Petits', 'Rapeyre', 'Speedo', 'Torpedos', 'Grapey', 'Pornic', 'Petitjean',
  ])(
    'allows %s',
    (s) => {
      expect(isClean(s)).toBe(true);
    },
  );
});

describe('mixesScripts', () => {
  it.each(['Mоss', 'fυck', 'Анна Smith'])('flags %s', (s) => expect(mixesScripts(s)).toBe(true));
  it.each(['Moss Back', 'Анна', 'Σοφία', 'Zoë_2'])('allows %s', (s) => expect(mixesScripts(s)).toBe(false));
});
