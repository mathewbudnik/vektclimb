import { QueryClient, QueryClientProvider, type InfiniteData } from '@tanstack/react-query';
import type { FeedPerson, FeedResponse, MilestoneCard as MilestoneCardData, SessionCard as SessionCardData, SessionDetail, TogetherCard as TogetherCardData } from '@vekt/shared';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FeedList, feedOptions, readFeedView } from '../screens/Feed';
import { PRIVATE_NOTE, SessionCard, shareTitle, sprayLine } from './cards/SessionCard';
import { MilestoneCard } from './cards/MilestoneCard';
import { TogetherCard } from './cards/TogetherCard';
import { feedKey } from './useFeed';
import { feedRespectCache, sessionRespectCache, socialLine, toggleRespect } from './Respect';
import { shareSession } from './share';
import { ShareNote } from './ShareNote';

// These tests cover the game-on wording; useGameOn is false until a gym loads.
vi.mock('../gym/useGameOn', () => ({ useGameOn: () => true }));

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
  comments: 0,
  ...over,
});

const response = (over: Partial<FeedResponse> = {}): FeedResponse => ({ cards: [], nextBefore: null, caughtUp: false, suggestions: null, ...over });

function render(node: ReactNode, seed?: { view: 'following' | 'crew' | 'gym'; data: FeedResponse }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  if (seed) qc.setQueryData(feedKey(seed.view), { pages: [seed.data], pageParams: [null] });
  return renderToStaticMarkup(<QueryClientProvider client={qc}>{node}</QueryClientProvider>);
}

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');

const go = () => {};
const card = (c: SessionCardData) => render(<SessionCard card={c} view="following" now={NOW} go={go} />);

describe('SessionCard', () => {
  it('titles a session with what was taken, then the stats', () => {
    const t = text(card(session({ pieceNames: ['Comp Wall 15', 'Geo 20'] })));
    expect(t).toContain('Took Comp Wall 15 and Geo 20');
    for (const label of ['Sends', 'Hardest', 'Flashes']) expect(t).toContain(label);
  });

  it('titles a session with nothing taken by its gym-local weekday', () => {
    const t = text(card(session({ piecesTaken: [], pieceNames: [] })));
    expect(t).toContain('Friday session'); // 2026-12-04
    expect(t).not.toContain('Took');
  });

  it('shows grades as hold-colour dots and text, hardest first, with no chip border', () => {
    const html = card(session());
    expect([...html.matchAll(/data-grade="([^"]+)"/g)].map((m) => m[1])).toEqual(['V5', 'V4', 'V3']);
    for (const m of html.matchAll(/<span[^>]*data-grade-chip[^>]*>/g)) expect(m[0]).not.toMatch(/border/);
    expect(html).toContain('background:#FC28FC'); // Pink
  });

  it('counts the grades past eight as "+n"', () => {
    expect(text(card(session({ moreGrades: 3 })))).toContain('+3');
  });

  it('links the card body to its session page', () => {
    expect(card(session())).toContain('href="/session/u-lena%3Asst%3A2026-12-04"');
  });

  it('counts respect across every kind, with the comments after it', () => {
    const reactions = { counts: { SEND: 1, BURL: 2, CLEAN: 0, RESPECT: 1 }, mine: [] };
    expect(text(card(session({ reactions, comments: 2 })))).toContain('4 gave respect · 2 comments');
    expect(text(card(session({ reactions, comments: 1 })))).toContain('4 gave respect · 1 comment');
    const none = card(session({ reactions: { counts: { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: 0 }, mine: [] } }));
    expect(none).not.toContain('data-social-line');
  });

  it("fills Respect in the accent when it's yours, with Comment and Share beside it", () => {
    const off = card(session());
    expect(off).toMatch(/data-respect="u-lena:sst:2026-12-04"[^>]*aria-pressed="false"/);
    const on = card(session({ reactions: { counts: { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: 1 }, mine: ['RESPECT'] } }));
    expect(on).toMatch(/data-respect="u-lena:sst:2026-12-04"[^>]*aria-pressed="true"[^>]*text-yours/);
    expect(on).toContain('aria-label="Comment"');
    expect(on).toContain('aria-label="Share"');
    expect(on).toContain('data-comment="u-lena:sst:2026-12-04"');
  });

  it("can't respect your own session, but shows its line", () => {
    const html = card(session({ own: true, person: person({ followable: false, following: false }) }));
    expect(html).toMatch(/data-respect="[^"]+"[^>]*disabled=""/);
    expect(text(html)).toContain('1 gave respect');
    expect(text(html)).toContain('You');
  });

  it('marks your own private session "Private" with the note instead of Respect', () => {
    const html = card(session({ own: true, private: true, person: person({ followable: false, following: false }) }));
    expect(text(html)).toContain('Private');
    expect(text(html)).toContain(PRIVATE_NOTE);
    expect(html).not.toContain('data-respect=');
  });

  it("titles the share sheet with whose session it is and where", () => {
    expect(shareTitle(session())).toBe("Lena's session at Silver Street");
    expect(shareTitle(session({ own: true }))).toBe('Your session at Silver Street');
  });
});

describe('Respect', () => {
  const pageWith = (c: SessionCardData): InfiniteData<FeedResponse> => ({ pages: [response({ cards: [c] })], pageParams: [null] });
  const cardIn = (qc: QueryClient) => (qc.getQueryData<InfiniteData<FeedResponse>>(feedKey('following'))!.pages[0]!.cards[0] as SessionCardData).reactions;

  it('says nothing with no respect and no comments', () => {
    expect(socialLine(0, 0)).toBeNull();
    expect(socialLine(0, 3)).toBe('3 comments');
    expect(socialLine(2, 0)).toBe('2 gave respect');
  });

  it('toggles RESPECT at once and sends it', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const qc = new QueryClient();
    qc.setQueryData(feedKey('following'), pageWith(session()));
    expect(await toggleRespect(qc, feedRespectCache('following'), 'u-lena:sst:2026-12-04')).toBe(true);
    expect(cardIn(qc)).toEqual({ counts: { SEND: 1, BURL: 0, CLEAN: 0, RESPECT: 1 }, mine: ['RESPECT'] });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/feed/reactions');
    expect(JSON.parse(String(init!.body))).toEqual({ targetType: 'session', targetId: 'u-lena:sst:2026-12-04', kind: 'RESPECT' });
    // A second tap takes it back.
    await toggleRespect(qc, feedRespectCache('following'), 'u-lena:sst:2026-12-04');
    expect(cardIn(qc)).toEqual({ counts: { SEND: 1, BURL: 0, CLEAN: 0, RESPECT: 0 }, mine: [] });
  });

  it('rolls back when the server refuses', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"error":"nope"}', { status: 500 })));
    const qc = new QueryClient();
    qc.setQueryData(feedKey('following'), pageWith(session()));
    expect(await toggleRespect(qc, feedRespectCache('following'), 'u-lena:sst:2026-12-04')).toBe(false);
    expect(cardIn(qc)).toEqual(session().reactions);
  });

  it('a failed first tap rolls back only itself when a second tap lands before it answers', async () => {
    let failFirst!: () => void;
    const first = new Promise<Response>((resolve) => (failFirst = () => resolve(new Response('{"error":"nope"}', { status: 500 }))));
    const fetchMock = vi.fn().mockReturnValueOnce(first).mockResolvedValueOnce(new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const qc = new QueryClient();
    qc.setQueryData(feedKey('following'), pageWith(session()));
    const cache = feedRespectCache('following');
    const tap1 = toggleRespect(qc, cache, 'u-lena:sst:2026-12-04'); // on
    const tap2 = toggleRespect(qc, cache, 'u-lena:sst:2026-12-04'); // off, accepted
    expect(await tap2).toBe(true);
    failFirst();
    expect(await tap1).toBe(false);
    // The server saw one toggle (tap 2) from off: Respect is on, and the cache agrees.
    expect(cardIn(qc)).toEqual({ counts: { SEND: 1, BURL: 0, CLEAN: 0, RESPECT: 1 }, mine: ['RESPECT'] });
  });

  it('refreshes both the feed and the session page after a tap, whichever was tapped', async () => {
    const qc = new QueryClient();
    const spy = vi.spyOn(qc, 'invalidateQueries');
    await toggleRespect(qc, sessionRespectCache('u-lena:sst:2026-12-04'), 'u-lena:sst:2026-12-04');
    const keys = spy.mock.calls.map((c) => (c[0] as { queryKey: unknown }).queryKey);
    expect(keys).toEqual(expect.arrayContaining([['feed'], ['session', 'u-lena:sst:2026-12-04']]));
  });

  it("patches a session page's detail under ['session', id]", () => {
    const cache = sessionRespectCache('x');
    expect(cache.key).toEqual(['session', 'x']);
    const detail = { reactions: { counts: { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: 0 }, mine: [] } } as unknown as SessionDetail;
    const flip = (t: SessionDetail['reactions']) => ({ ...t, mine: ['RESPECT' as const] });
    expect((cache.apply(detail, 'x', flip) as SessionDetail).reactions.mine).toEqual(['RESPECT']);
  });
});

describe('shareSession', () => {
  const args = { title: "Lena's session at Silver Street", url: 'https://vekt.test/session/x' };

  it('uses the share sheet where there is one', async () => {
    const share = vi.fn(async () => {});
    vi.stubGlobal('navigator', { share });
    expect(await shareSession(args)).toBe('shared');
    expect(share).toHaveBeenCalledWith(args);
  });

  it('a closed share sheet is cancelled, not a failure', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { share: vi.fn(async () => Promise.reject(new DOMException('cancel', 'AbortError'))), clipboard: { writeText } });
    expect(await shareSession(args)).toBe('cancelled');
    expect(writeText).not.toHaveBeenCalled();
  });

  it('a refused share sheet falls back to copying', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { share: vi.fn(async () => Promise.reject(new DOMException('no', 'NotAllowedError'))), clipboard: { writeText } });
    expect(await shareSession(args)).toBe('copied');
  });

  it('copies the link where there is no share sheet', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    expect(await shareSession(args)).toBe('copied');
    expect(writeText).toHaveBeenCalledWith(args.url);
  });

  it('fails when neither works', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn(async () => Promise.reject(new Error('blocked'))) } });
    expect(await shareSession(args)).toBe('failed');
    vi.stubGlobal('navigator', {});
    expect(await shareSession(args)).toBe('failed');
  });

  it('says Link copied, or shows the link to copy by hand when nothing worked', () => {
    expect(text(render(<ShareNote note={{ kind: 'copied' }} />))).toContain('Link copied');
    const failed = render(<ShareNote note={{ kind: 'failed', url: args.url }} />);
    expect(failed).toContain('role="status"');
    expect(text(failed)).toContain("Couldn't copy. Here's the link:");
    expect(failed).toMatch(/<input[^>]*readOnly=""[^>]*value="https:\/\/vekt.test\/session\/x"/);
    expect(render(<ShareNote note={null} />)).toContain('class="sr-only"');
  });
});

describe('Feed tabs while crews are parked', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
  });

  it('offers Following and This gym only', () => {
    expect(feedOptions().map((o) => o.label)).toEqual(['Following', 'This gym']);
  });

  it('reads a remembered crew view as Following', () => {
    store.set('vekt.feedView', 'crew');
    expect(readFeedView()).toBe('following');
    store.set('vekt.feedView', 'gym');
    expect(readFeedView()).toBe('gym');
  });

  it('vekt.unpark=crews brings the Crew tab and the remembered view back', () => {
    store.set('vekt.unpark', 'crews');
    store.set('vekt.feedView', 'crew');
    expect(feedOptions().map((o) => o.label)).toEqual(['Following', 'Crew', 'This gym']);
    expect(readFeedView()).toBe('crew');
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
  const tcard: TogetherCardData = {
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

  it("gives another climber's row a Respect button on their session, and your row only its count", () => {
    const html = render(<TogetherCard card={tcard} view="following" now={NOW} meId="me" />);
    expect(html).toMatch(/data-respect="u-lena:sst:2026-12-04"[^>]*aria-pressed="false"/);
    expect(html).toMatch(/data-respect="me:sst:2026-12-04"[^>]*disabled=""/);
    expect(html).toContain('Respect on your session: 2');
  });
});

describe('names open the climber page', () => {
  const link = (html: string) => html.match(/data-climber-link="([^"]+)"/g) ?? [];

  it('a session card links a shown person to /climber/<id>', () => {
    const html = card(session());
    expect(html).toMatch(/<a[^>]*href="\/climber\/u-lena"[^>]*data-climber-link="u-lena"|<a[^>]*data-climber-link="u-lena"[^>]*href="\/climber\/u-lena"/);
    // Name and avatar are two links, one tab stop.
    expect(link(html)).toHaveLength(2);
    expect(html).toContain('tabindex="-1"');
  });

  it('encodes the id in the path', () => {
    expect(card(session({ person: person({ userId: 'u a/b' }) }))).toContain('href="/climber/u%20a%2Fb"');
  });

  it('"A climber" and your own session have no link', () => {
    expect(link(card(session({ person: person({ name: 'A climber' }) })))).toHaveLength(0);
    expect(link(card(session({ own: true })))).toHaveLength(0);
  });

  it('a milestone card links the person', () => {
    const m = { id: 'm1', type: 'milestone', at: NOW, person: person(), kind: 'grade', value: 'V5', detail: 'x', congrats: 0, mine: false } as unknown as MilestoneCardData;
    const html = render(<MilestoneCard card={m} view="following" now={NOW} meId="me" go={go} />);
    expect(link(html).length).toBeGreaterThan(0);
    expect(html).toContain('href="/climber/u-lena"');
    expect(link(render(<MilestoneCard card={{ ...m, person: person({ name: 'A climber' }) }} view="following" now={NOW} meId="me" go={go} />))).toHaveLength(0);
  });

  it('a together row links another climber, not you', () => {
    const t: TogetherCardData = {
      id: 'together:x',
      type: 'together',
      at: NOW,
      gym: 'sst',
      day: '2026-12-04',
      start: NOW - 1000,
      end: NOW,
      people: [
        { person: person(), sessionId: 'u-lena:sst:2026-12-04', sends: 6, hardest: 'V5', piecesTaken: [], reactions: { counts: { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: 0 }, mine: [] } },
        { person: person({ userId: 'me', name: 'Max' }), sessionId: 'me:sst:2026-12-04', sends: 4, hardest: 'V3', piecesTaken: [], reactions: { counts: { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: 0 }, mine: [] } },
      ],
      pieceNames: [],
    };
    const html = render(<TogetherCard card={t} view="following" now={NOW} meId="me" go={go} />);
    expect(html).toContain('href="/climber/u-lena"');
    expect(html).not.toContain('href="/climber/me"');
  });
});

describe('the spray wall line', () => {
  it('counts the spray sends and names the hardest', () => {
    expect(sprayLine(session({ sends: 14, spray: { sends: 9, hardestName: 'Night Shift' } }))).toBe('9 on the spray wall · hardest Night Shift');
  });
  it('says All when every send was on the spray wall, and leaves the name off when there is none to show', () => {
    expect(sprayLine(session({ sends: 3, spray: { sends: 3, hardestName: null } }))).toBe('All 3 on the spray wall');
  });
  it('is nothing with no spray send, or from a server that does not send it', () => {
    expect(sprayLine(session({ spray: null }))).toBeNull();
    expect(sprayLine(session({ spray: undefined }))).toBeNull();
    expect(sprayLine(session({ spray: { sends: 0, hardestName: null } }))).toBeNull();
  });
  it('is one muted line on the post', () => {
    const h = card(session({ sends: 14, spray: { sends: 9, hardestName: 'Night Shift' } }));
    expect(h).toMatch(/<p data-spray-line="true" class="[^"]*text-fg-muted[^"]*">9 on the spray wall · hardest Night Shift<\/p>/);
    expect(card(session())).not.toContain('data-spray-line');
  });
});
