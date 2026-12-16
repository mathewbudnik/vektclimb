// Static renders of the map-first social sheets' bodies (FeedSheet, ProjectsSheet, the one session screen): what each
// state says and links.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DEFAULT_GYM, type FeedPerson, type FeedResponse, type ListPage, type Me, type MyList, type Projects, type SessionCard, type SessionDetail } from '@vekt/shared';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ListBody } from '../../lists/glass/ListView';
import { ProjectsBody } from '../../projects/glass/ProjectsBody';
import { ME_KEY } from '../../session';
import { feedKey } from '../useFeed';
import { FeedPosts } from './FeedPosts';
import { SessionBody, SessionHead, sessionWhen } from './SessionView';

// Crews, divisions and the feed are paused in a normal build (parked.ts); these tests are about them being on.
vi.stubEnv('VITE_EXTRAS_DEFAULT', '1');

const NOW = Date.UTC(2026, 11, 4, 20); // Friday 4 Dec 2026, 14:00 in Houston
const H = 3_600_000;

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  // Nothing in a static render should reach the network.
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const person = (userId: string, name: string, following = true): FeedPerson => ({ userId, name, ink: null, grade: 'V5', followable: true, following });
const tally = (respect: number, mine = false) => ({ counts: { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: respect }, mine: mine ? (['RESPECT'] as const).slice() : [] });

const session = (over: Partial<SessionCard> = {}): SessionCard => ({
  id: 'lena:sst:2026-12-04',
  type: 'session',
  at: NOW - 2 * H,
  person: person('lena', 'Lena'),
  gym: 'sst',
  day: '2026-12-04',
  start: NOW - 4 * H,
  end: NOW - 2 * H,
  private: false,
  own: false,
  piecesTaken: [],
  pieceNames: [],
  sends: 7,
  hardest: 'V5',
  flashes: 2,
  grades: [
    { grade: 'V5', hold: 'Black' },
    { grade: 'V4', hold: 'Pink' },
  ],
  moreGrades: 5,
  faNames: [],
  reactions: tally(3),
  comments: 2,
  ...over,
});

function render(node: ReactNode, seed: (qc: QueryClient) => void): string {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  seed(qc);
  return renderToStaticMarkup(<QueryClientProvider client={qc}>{node}</QueryClientProvider>);
}
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
const feed = (page: Partial<FeedResponse>) => (qc: QueryClient) =>
  qc.setQueryData(feedKey('following'), { pages: [{ cards: [], nextBefore: null, caughtUp: true, suggestions: null, ...page }], pageParams: [null] });

describe('FeedPosts', () => {
  it('shows followed people’s posts by day, with Respect, comment counts and Congratulate', () => {
    const html = render(
      <FeedPosts meId="me" onOpen={() => {}} />,
      feed({
        cards: [
          session(),
          { id: 'm1', type: 'milestone', at: NOW - 3 * H, person: person('sam', 'Sam'), kind: 'grade', value: 'V6', detail: 'Pearl', congrats: 2, mine: false },
          session({ id: 'kai:sst:2026-12-03', at: NOW - 26 * H, person: person('kai', 'Kai'), sends: 1, hardest: 'V3', flashes: 0, grades: [], moreGrades: 0, reactions: tally(0), comments: 0 }),
          session({ id: 'stranger:sst:2026-12-04', person: person('x', 'Stranger', false) }),
        ],
      }),
    );
    const t = text(html);
    expect(t).toContain('Today');
    expect(t).toContain('Yesterday');
    expect(t).toContain('7 sends · hardest V5 · 2 flashes');
    expect(t).toContain('+5');
    expect(t).toContain('2 comments');
    expect(t).toContain('Sam sent their first V6');
    expect(t).toContain('Congratulate');
    expect(t).toContain('2 congratulated');
    expect(t).toContain('1 send · V3');
    expect(t).not.toContain('Stranger');
    expect(html).toContain('data-respect="off"');
    expect(html.match(/data-feed-post="session"/g)).toHaveLength(2);
    expect(t).toContain('That\'s everything from the last four weeks.');
  });

  it('draws each post as a group of the kit rows, and a climber’s initial goes to their profile (not your own)', () => {
    const html = render(<FeedPosts meId="me" onOpen={() => {}} onPerson={() => {}} />, feed({ cards: [session(), session({ id: 'me:sst:2026-12-04', own: true, person: person('me', 'Mat') })] }));
    expect(html).toMatch(/<article data-feed-post="session" data-feed-post-id="lena:sst:2026-12-04"><div class="mx-4 mt-5 [^"]*mx-0! mt-0!"/);
    expect(html).toContain('vekt-glass-row');
    expect(html).toMatch(/data-person="lena" aria-label="Open Lena&#x27;s profile"/);
    expect(html).not.toContain('data-person="me"');
    // Without somewhere to go, the initial is just an initial.
    expect(render(<FeedPosts meId="me" onOpen={() => {}} />, feed({ cards: [session()] }))).not.toContain('data-person=');
  });

  it('with nobody followed, says what to do and offers climbers to follow', () => {
    const t = text(render(<FeedPosts meId="me" onOpen={() => {}} />, feed({ suggestions: [person('ana', 'Ana', false)], cards: [session({ person: person('y', 'Gym regular', false) })] })));
    expect(t).toContain("You don't follow anyone yet.");
    expect(t).toContain('Ana');
    expect(t).toContain('Climbs V5');
    expect(t).toContain('Follow');
    expect(t).not.toContain('Gym regular');
  });

  it('says so when the people you follow logged nothing in four weeks', () => {
    const t = text(render(<FeedPosts meId="me" onOpen={() => {}} />, feed({})));
    expect(t).toContain('No sends from people you follow in the last four weeks.');
  });
});

const detail = (over: Partial<SessionDetail> = {}): SessionDetail => ({
  id: 'lena:sst:2026-12-04',
  person: person('lena', 'Lena'),
  own: false,
  private: false,
  gym: 'sst',
  day: '2026-12-04',
  startAt: NOW - 4 * H,
  minutes: 100,
  sends: 2,
  flashes: 1,
  hardest: 'V5',
  piecesTaken: [],
  pieceNames: [],
  climbs: [
    { ascentId: 'a1', climbId: 'c1', clipId: null, at: NOW - 3 * H, grade: 'V5', hold: 'Blue', holdHex: '#376BFB', wall: 'Pearl', flash: true, scored: true, reason: null },
    { ascentId: 'a2', climbId: 'p1', clipId: null, at: NOW - 3 * H, grade: 'V3', hold: 'Green', holdHex: null, wall: 'Spray wall', flash: false, scored: true, reason: null, spray: { problemId: 'p1', problemAvailable: true }, problemName: 'Night Shift' },
  ],
  reactions: tally(1, true),
  comments: [{ id: 'k1', author: person('sam', 'Sam'), body: 'Strong send on the blue.', at: NOW - H, own: false }],
  ...over,
});

const SID = 'lena:sst:2026-12-04';
const ME: Me = { id: 'me', displayName: 'Mat', profileComplete: true, crewId: null } as Me;
/** A session in the cache, and who is signed in (null: nobody). */
const withSession =
  (d: SessionDetail | null, me: Me | null = ME, id = SID) =>
  (qc: QueryClient) => {
    qc.setQueryData([...ME_KEY, DEFAULT_GYM], me);
    qc.setQueryData(['session', id], d);
  };
const body = (extra: Partial<Parameters<typeof SessionBody>[0]> = {}, id = SID) => <SessionBody id={id} onClimb={() => {}} onSafety={() => {}} {...extra} />;

describe('SessionBody', () => {
  it('lists the climbs (a set climb opens, a spray problem only with somewhere to open it), Respect and the comments with a field', () => {
    const html = render(body(), withSession(detail()));
    const t = text(html);
    expect(t).toContain('2 climbs');
    expect(html).toContain('aria-label="Open the V5 blue on Pearl"');
    expect(t).toContain('Flash');
    expect(t).toContain('Night Shift');
    expect(html).not.toContain('aria-label="V3 Night Shift on Spray wall, open the problem"');
    expect(html).toContain('data-respect="on"');
    expect(t).toContain('1 comment');
    expect(t).toContain('Strong send on the blue.');
    expect(html).toContain('data-comment-composer');
    // The climbs are the kit's rows.
    expect(html).toMatch(/<button[^>]*data-session-climb="a1"[^>]*class="vekt-glass-row/);
    const opens = render(body({ onProblem: () => {} }), withSession(detail()));
    expect(opens).toContain('aria-label="V3 Night Shift on Spray wall, open the problem"');
  });

  it('puts who climbed it first, to their profile; never on your own session', () => {
    const theirs = render(body({ onPerson: () => {} }), withSession(detail()));
    expect(theirs).toMatch(/data-row="person"[^>]*aria-label="Open Lena&#x27;s profile"/);
    expect(text(theirs)).toContain('Lena Climbs V5');
    const own = render(body({ onPerson: () => {} }, 'me:sst:2026-12-04'), withSession(detail({ id: 'me:sst:2026-12-04', own: true, person: person('me', 'Mat') }), ME, 'me:sst:2026-12-04'));
    expect(own).not.toContain('data-row="person"');
  });

  it('says why a send was not scored, and shows its note', () => {
    const climbs: SessionDetail['climbs'] = [
      { ascentId: 'a3', climbId: 'c3', clipId: null, at: NOW - 3 * H, grade: 'V3', hold: 'Black', holdHex: null, wall: 'Pearl', flash: false, scored: false, reason: 'stale', note: 'Heel hook on the lip.' },
      { ascentId: 'a4', climbId: 'c4', clipId: null, at: NOW - 3 * H, grade: 'V2', hold: 'Red', holdHex: null, wall: 'Geo', flash: false, scored: false, reason: 'game_off' },
    ];
    const html = render(body(), withSession(detail({ climbs })));
    const t = text(html);
    expect(t).toContain('Pearl · logged too late');
    expect(t).toContain('Heel hook on the lip.');
    expect(t).toContain('Not scored');
    expect(html).toContain('data-session-note');
    expect(html).toMatch(/data-session-climb="a3" data-scored="false"/);
    // A game-off send is a plain send: nothing was missed.
    expect(html).toMatch(/data-session-climb="a4" data-scored="true"/);
  });

  it('gives each of your own set-climb sends a ⋯ for Edit and Delete; none on a spray send or on someone else', () => {
    const own = render(body({}, 'me:sst:2026-12-04'), withSession(detail({ id: 'me:sst:2026-12-04', own: true, person: person('me', 'Mat') }), ME, 'me:sst:2026-12-04'));
    expect([...own.matchAll(/data-ascent-menu="([^"]+)"/g)].map((m) => m[1])).toEqual(['a1']);
    expect(own).toContain('aria-label="More for this send"');
    expect(render(body(), withSession(detail()))).not.toContain('data-ascent-menu');
  });

  it('keeps a private session private: the private line, no Respect and no comments; says when the session is gone', () => {
    const html = render(body({}, 'me:sst:2026-12-04'), withSession(detail({ id: 'me:sst:2026-12-04', own: true, private: true, comments: [] }), ME, 'me:sst:2026-12-04'));
    const own = text(html);
    expect(own).toContain('Private. Hidden from the feed.');
    expect(own).toContain('Private sessions take no comments.');
    expect(html).toContain('data-session-private');
    expect(html).not.toContain('data-respect');
    const gone = text(render(body({}, 'x:sst:2026-12-04'), withSession(null, ME, 'x:sst:2026-12-04')));
    expect(gone).toContain("This session isn't there any more.");
  });

  it('asks to sign in only when signed out; an unfinished profile is told to finish it', () => {
    const out = text(render(body(), withSession(detail(), null)));
    expect(out).toContain('Sign in to see this session. Sign in');
    const half = text(render(body(), withSession(detail(), { ...ME, profileComplete: false })));
    expect(half).toContain('Finish your profile to see this session. Finish profile');
    expect(half).not.toContain('Sign in');
  });
});

describe('SessionHead', () => {
  it('titles the session with its day, where and when under it; shorter beside Back', () => {
    const root = render(<SessionHead id={SID} onClose={() => {}} onSafety={() => {}} />, withSession(detail()));
    expect(root).toMatch(/<h2 class="type-title[^"]*">Friday, Dec 4<\/h2>/);
    expect(text(root)).toContain('Silver Street · 10:00 AM · 1h 40m');
    expect(root).not.toContain('data-control="back"');
    const pushed = render(<SessionHead id={SID} onBack={() => {}} backLabel="Back to the feed" onClose={() => {}} onSafety={() => {}} />, withSession(detail()));
    expect(pushed).toMatch(/<h2 class="type-title[^"]*">Fri, Dec 4<\/h2>/);
    expect(pushed).toContain('aria-label="Back to the feed"');
  });

  it('reads the day and gym from the id before the session is in', () => {
    expect(text(render(<SessionHead id={SID} onClose={() => {}} onSafety={() => {}} />, () => {}))).toContain('Friday, Dec 4 Silver Street');
    // Each part holds together (no-break spaces): a header too narrow for the line wraps it at a dot.
    expect(sessionWhen({ gym: 'memorial', startAt: NOW - 4 * H, minutes: null })).toBe('Memorial\u00a0City · 10:00\u00a0AM');
    expect(sessionWhen({ gym: 'sst', startAt: NOW - 4 * H, minutes: 95 })).toBe('Silver\u00a0Street · 10:00\u00a0AM · 1h\u00a035m');
  });
});

const project = (climbId: string, wallId: string, wall: string, over: Partial<Projects['open'][number]> = {}): Projects['open'][number] => ({
  climbId,
  gym: 'sst',
  wallId,
  wall,
  grade: 'V4',
  hold: 'Blue',
  holdColor: '#376BFB',
  setStartedAt: Date.UTC(2026, 10, 12, 18), // noon in Houston
  tries: 3,
  sentOnTry: null,
  sentAt: null,
  createdAt: 0,
  ...over,
});
const myList = (id: string, name: string): MyList => ({ id, name, public: false, count: 4, updatedAt: 0 });

describe('ProjectsBody', () => {
  it('groups open projects by wall, lists the sent ones, then the lists with New list', () => {
    const html = render(<ProjectsBody current="sst" onClimb={() => {}} onList={() => {}} />, (qc) => {
      qc.setQueryData(['projects'], {
        open: [project('c1', 'w1', 'Comp Wall'), project('c2', 'w2', 'Pearl', { tries: 0 }), project('c3', 'w1', 'Comp Wall', { tries: 1 })],
        sent: [project('c4', 'w2', 'Pearl', { sentOnTry: 1, sentAt: Date.UTC(2026, 11, 2, 18) })],
        tries: 14,
      } satisfies Projects);
      qc.setQueryData(['lists', 'mine'], { lists: [myList('l1', 'Board ideas')] });
    });
    const t = text(html);
    expect(t).toContain('Open');
    expect(t).toContain('Comp Wall');
    expect(t).toContain('3 tries');
    expect(t).toContain('Not tried');
    expect(t).toContain('1 try');
    expect(t).toContain('Set 12 Nov');
    expect(t).toContain('Pearl · 2 Dec');
    expect(t).toContain('Flash');
    expect(t).toContain('Board ideas');
    expect(t).toContain('4 climbs · Private');
    expect(t).toContain('New list');
    expect(html.match(/data-projects-wall=/g)).toHaveLength(2);
    expect(html.indexOf('data-project="c3"')).toBeLessThan(html.indexOf('data-project="c2"')); // same wall stays together
  });

  it('says how to start with no projects and no lists', () => {
    const t = text(
      render(<ProjectsBody current="sst" onClimb={() => {}} onList={() => {}} />, (qc) => {
        qc.setQueryData(['projects'], { open: [], sent: [], tries: 0 } satisfies Projects);
        qc.setQueryData(['lists', 'mine'], { lists: [] });
      }),
    );
    expect(t).toContain('No projects yet. Tap a climb on the map, then Project.');
    expect(t).toContain('No lists yet.');
    expect(t).not.toContain('Tries');
  });
});

describe('ListBody', () => {
  it('shows the climbs, a retired one as no longer on the wall', () => {
    const page: ListPage = {
      id: 'l1',
      name: 'Board ideas',
      public: false,
      own: true,
      owner: { id: 'me', name: 'Mat' },
      updatedAt: 0,
      items: [
        { climbId: 'c1', gymSlug: 'sst', wallId: 'w1', wallName: 'Pearl', grade: 'V4', kind: 'boulder', holdColor: '#376BFB', holdColor2: null, live: true, youSent: true, addedAt: 0 },
        { climbId: 'c2', gymSlug: 'sst', wallId: 'w2', wallName: 'Geo', grade: 'V2', kind: 'boulder', holdColor: '#FC0D1B', holdColor2: null, live: false, youSent: false, addedAt: 0 },
      ],
    };
    const html = render(<ListBody id="l1" mode="idle" setMode={() => {}} onClimb={() => {}} onDeleted={() => {}} />, (qc) => qc.setQueryData(['lists', 'page', 'l1'], page));
    const t = text(html);
    expect(t).toContain('Pearl · Sent');
    expect(t).toContain('No longer on the wall');
    expect(html).toContain('data-list-retired');
    expect(html.match(/data-list-item=/g)).toHaveLength(2);
  });
});
