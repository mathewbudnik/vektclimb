import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { FeedPerson, FeedResponse, SessionCard as SessionCardData, TogetherCard as TogetherCardData } from '@vekt/shared';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FeedList } from '../screens/Feed';
import { SessionCard } from './cards/SessionCard';
import { TogetherCard } from './cards/TogetherCard';
import { feedKey } from './useFeed';

const NOW = Date.UTC(2026, 11, 4, 20);

beforeEach(() => {
  // Nothing in a static render should reach the network; anything that tries gets an empty 200.
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })));
});
afterEach(() => vi.unstubAllGlobals());

const person = (over: Partial<FeedPerson> = {}): FeedPerson => ({
  userId: 'u-lena',
  name: 'Lena',
  ink: 'teal',
  grade: 'V6',
  followable: true,
  following: true,
  ...over,
});

const session = (over: Partial<SessionCardData> = {}): SessionCardData => ({
  id: 'u-lena:sst:2026-12-04',
  type: 'session',
  at: NOW - 2 * 3_600_000,
  person: person(),
  gym: 'sst',
  day: '2026-12-04',
  start: NOW - 4 * 3_600_000,
  end: NOW - 2 * 3_600_000,
  private: false,
  own: false,
  piecesTaken: ['w15'],
  pieceNames: ['Comp Wall 15'],
  sends: 7,
  hardest: 'V5',
  flashes: 2,
  grades: [
    { grade: 'V5', hold: 'Black' },
    { grade: 'V4', hold: 'Pink' },
    { grade: 'V3', hold: null },
  ],
  moreGrades: 0,
  faNames: [],
  reactions: { counts: { SEND: 1, BURL: 0, CLEAN: 0, RESPECT: 0 }, mine: [] },
  ...over,
});

const response = (over: Partial<FeedResponse> = {}): FeedResponse => ({ cards: [], nextBefore: null, caughtUp: false, suggestions: null, ...over });

function render(node: ReactNode, seed?: { view: 'following' | 'crew' | 'gym'; data: FeedResponse }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  if (seed) qc.setQueryData(feedKey(seed.view), { pages: [seed.data], pageParams: [null] });
  return renderToStaticMarkup(<QueryClientProvider client={qc}>{node}</QueryClientProvider>);
}

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');

describe('SessionCard', () => {
  it('says what was taken, then the stats and the grade chips hardest first', () => {
    const html = render(<SessionCard card={session()} view="following" now={NOW} />);
    const t = text(html);
    expect(t).toContain('Took Comp Wall 15');
    expect(t).toContain('Sends');
    expect(t).toContain('Hardest');
    expect(t).toContain('Flashes');
    const chips = [...html.matchAll(/data-grade-chip="([^"]+)"/g)].map((m) => m[1]);
    expect(chips).toEqual(['V5', 'V4', 'V3']);
  });

  it('counts the grades past eight as "+n"', () => {
    const t = text(render(<SessionCard card={session({ moreGrades: 3 })} view="following" now={NOW} />));
    expect(t).toContain('+3');
  });

  it('marks your own private session "Private" and shows no reactions', () => {
    const html = render(<SessionCard card={session({ own: true, private: true, person: person({ followable: false, following: false }) })} view="following" now={NOW} />);
    expect(text(html)).toContain('Private');
    expect(html).not.toContain('data-reaction=');
    expect(text(html)).not.toContain('No reactions yet');
  });

  it('shows your own public post a tally instead of buttons', () => {
    const html = render(<SessionCard card={session({ own: true })} view="following" now={NOW} />);
    expect(html).not.toContain('data-reaction=');
    expect(text(html)).toContain('Send 1');
  });
});

describe('FeedList', () => {
  it('ends with the caught-up line', () => {
    const t = text(render(<FeedList view="gym" meId="me" go={() => {}} />, { view: 'gym', data: response({ cards: [session()], caughtUp: true }) }));
    expect(t).toContain("That's the last four weeks. Go climb.");
    expect(t).not.toContain('Show older');
  });

  it('offers "Show older" while there is more', () => {
    const t = text(render(<FeedList view="gym" meId="me" go={() => {}} />, { view: 'gym', data: response({ cards: [session()], nextBefore: '1:x' }) }));
    expect(t).toContain('Show older');
  });

  it('an empty Following says so and suggests people to follow, above the gym cards', () => {
    const data = response({ cards: [session()], suggestions: [person({ userId: 'u-sam', name: 'Sam', following: false })] });
    const t = text(render(<FeedList view="following" meId="me" go={() => {}} />, { view: 'following', data }));
    expect(t).toContain("You don't follow anyone yet");
    expect(t).toContain('Sam');
    expect(t).toContain('Follow');
    expect(t.indexOf("You don't follow anyone yet")).toBeLessThan(t.indexOf('Took Comp Wall 15'));
  });
});

describe('TogetherCard', () => {
  const tally = (send: number, mine: ('SEND' | 'BURL' | 'CLEAN' | 'RESPECT')[] = []) => ({ counts: { SEND: send, BURL: 0, CLEAN: 0, RESPECT: 0 }, mine });
  const card: TogetherCardData = {
    id: 'together:sst:2026-12-04:a,b',
    type: 'together',
    at: NOW - 3_600_000,
    gym: 'sst',
    day: '2026-12-04',
    start: NOW - 4 * 3_600_000,
    end: NOW - 3_600_000,
    people: [
      { person: person(), sessionId: 'u-lena:sst:2026-12-04', sends: 6, hardest: 'V5', piecesTaken: [], reactions: tally(1) },
      { person: person({ userId: 'me', name: 'Max', followable: false, following: false }), sessionId: 'me:sst:2026-12-04', sends: 4, hardest: 'V3', piecesTaken: [], reactions: tally(2) },
    ],
    pieceNames: [],
  };

  it("gives another climber's row reaction buttons on their session, and your row a tally", () => {
    const html = render(<TogetherCard card={card} view="following" now={NOW} meId="me" />);
    const buttons = [...html.matchAll(/data-reaction-target="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(buttons)).toEqual(new Set(['u-lena:sst:2026-12-04']));
    expect(html).toContain('data-reaction-tally="me:sst:2026-12-04"');
    expect(text(html)).toContain('Send 2');
  });
});
