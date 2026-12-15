// Static renders of the map-first social sheets' bodies (FeedSheet, ProjectsSheet): what each state says and links.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { FeedPerson, FeedResponse, ListPage, MyList, Projects, SessionCard, SessionDetail } from '@vekt/shared';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ListBody } from '../../lists/glass/ListView';
import { ProjectsBody } from '../../projects/glass/ProjectsBody';
import { feedKey } from '../useFeed';
import { FeedPosts } from './FeedPosts';
import { SessionBody } from './SessionView';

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

describe('SessionBody', () => {
  it('lists the climbs (a set climb opens, a spray problem does not), Respect and the comments with a field', () => {
    const html = render(<SessionBody id="lena:sst:2026-12-04" onClimb={() => {}} onSafety={() => {}} />, (qc) => qc.setQueryData(['session', 'lena:sst:2026-12-04'], detail()));
    const t = text(html);
    expect(t).toContain('2 climbs');
    expect(html).toContain('aria-label="Open the V5 blue on Pearl"');
    expect(t).toContain('Flash');
    expect(t).toContain('Night Shift');
    expect(html).not.toContain('aria-label="Open the V3');
    expect(html).toContain('data-respect="on"');
    expect(t).toContain('1 comment');
    expect(t).toContain('Strong send on the blue.');
    expect(html).toContain('data-comment-composer');
  });

  it('takes no comments on a private session, and says when the session is gone', () => {
    const own = text(render(<SessionBody id="me:sst:2026-12-04" onClimb={() => {}} onSafety={() => {}} />, (qc) => qc.setQueryData(['session', 'me:sst:2026-12-04'], detail({ id: 'me:sst:2026-12-04', own: true, private: true, comments: [] }))));
    expect(own).toContain('Private sessions take no comments.');
    const gone = text(render(<SessionBody id="x:sst:2026-12-04" onClimb={() => {}} onSafety={() => {}} />, (qc) => qc.setQueryData(['session', 'x:sst:2026-12-04'], null)));
    expect(gone).toContain("This session isn't there any more.");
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
