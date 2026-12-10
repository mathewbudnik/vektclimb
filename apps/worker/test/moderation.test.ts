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
    // one 1–2 letter piece next to a longer one
    'f uck', 'fuc k', 'F.uck', 'Fuc.k', 'bi tch', 'b itch', 'bitc h', 'cun t', 'c unt', 'shi t', 's hit', 'wh ore',
    'ped o',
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
    'Bass Hole', 'Zoë B',
    // two-word names with a short particle; an exception at a word's edge doesn't join
    'Jo Ann', 'Al Pacino', 'De Luca', 'Le Bon', 'Mo Shah', 'Kinoshita S',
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

describe('isClean modes', () => {
  it('comment mode allows ordinary swearing', () => {
    expect(isClean('that crimp is fucking sharp', 'comment')).toBe(true);
    expect(isClean('shit beta', 'comment')).toBe(true);
  });
  it.each([
    'nig\u200Bger', 'nig\u00ADger', 'nig\u200Dger', 'nig\uFEFFger', 'nig\u2060ger',
    'nigGer', 'fagGot', 'retArd', 'hitLer',
    'nig.ger', 'fag-got', 'n.i.g.g.e.r', 'n\u200B.i-g_g.e.r',
    'fag', 'you fag', 'spic', 'kike', 'chink', 'tranny', 'dyke', 'rape', 'raped', 'rapes',
    'n\u0131gger', 'ni\u0261\u0261er', 'f\u0251ggot', 'f\u0251g',
  ])('comment mode refuses the bypass %s', (s) => {
    expect(isClean(s, 'comment')).toBe(false);
  });
  it('comment mode maps dotless i, IPA g and a, and palochka', () => {
    expect(isClean('n\u0131\u0261\u0261er', 'comment')).toBe(false);
    expect(isClean('f\u0251\u0261\u0261ot', 'comment')).toBe(false);
    expect(isClean('hit\u04C0er', 'comment')).toBe(false);
  });
  it('comment mode keeps ordinary climbing comments', () => {
    for (const s of [
      'Great beta on the crimps, send it', 'The crux is the dyno to the pass-through', 'grape', 'Scunthorpe',
      'the hitchcock route', 'assistant', 'therapist', 'class-ic', 'pass-ion', 'Hit. Then pull', 'cassette ass sex',
    ]) expect(isClean(s, 'comment'), s).toBe(true);
  });
  it('name mode is unchanged for those words', () => {
    for (const s of ['grape', 'Scunthorpe', 'the hitchcock route', 'assistant', 'therapist', 'Great beta on the crimps']) {
      expect(isClean(s, 'name'), s).toBe(true);
    }
    for (const s of ['fag', 'dyke', 'rape']) expect(isClean(s, 'name'), s).toBe(false);
    expect(isClean('nig\u200Bger', 'name')).toBe(false);
  });
  it('comment mode still blocks slurs and hate', () => {
    expect(isClean('you f a g g o t', 'comment')).toBe(false);
    expect(isClean('heil hitler', 'comment')).toBe(false);
  });
  it('name mode is unchanged', () => {
    expect(isClean('BigShit')).toBe(false);
    expect(isClean('Scunthorpe')).toBe(true);
  });
});

describe('reserved names', () => {
  it.each(['A climber', 'a climber', 'A  CLIMBER', 'A.Climber', 'A_climber', 'AClimber', 'A cl1mber', 'Α climber', 'A crew', 'A-CREW', "A'crew", 'acrew'])(
    'refuses %s as a name',
    (name) => expect(isClean(name)).toBe(false),
  );
  it.each(['A climbers crew', 'Climber', 'Crew Love', 'Acre', 'A Crewe'])('still allows %s', (name) => expect(isClean(name)).toBe(true));
  it('does not apply to comments', () => expect(isClean('a climber did this', 'comment')).toBe(true));
});
