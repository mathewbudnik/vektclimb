import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router';
import { DEFAULT_GYM, type FeedPerson, type Me, type SessionComment, type SessionDetail } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PRIVATE_NOTE } from '../feed/cards/SessionCard';
import { sessionPath } from '../feed/share';
import { addComment, commentActions, commentError, removeComment } from './Comments';
import { SessionView, commentFromSearch, duration, startLabel } from './SessionPage';
import { fetchSessionDetail, idFromParam, sessionDetailKey } from './useSessionDetail';
import { ApiError, ME_KEY } from '../session';
import { BETA_STATUS_KEY } from '../beta/useBeta';
import { SheetContext } from '../design/sheetContext';

// Crews, divisions and the feed are paused in a normal build (parked.ts); these tests are about them being on.
vi.stubEnv('VITE_EXTRAS_DEFAULT', '1');

// These tests cover the game-on wording; useGameOn is false until a gym loads.
vi.mock('../gym/useGameOn', () => ({ useGameOn: () => true }));

const ID = 'u-lena:sst:2026-12-01';
// Tue 1 Dec 2026, 6:12 PM in Houston (UTC-6).
const START = Date.UTC(2026, 11, 2, 0, 12);

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const person = (over: Partial<FeedPerson> = {}): FeedPerson => ({
  userId: 'u-lena',
  name: 'Lena K.',
  ink: 'teal',
  grade: 'V6',
  followable: true,
  following: true,
  ...over,
});

const comment = (over: Partial<SessionComment> = {}): SessionComment => ({
  id: 'c1',
  author: person({ userId: 'u-sam', name: 'Sam R.' }),
  body: 'That Comp Wall 15 heel is brutal. Nice.',
  at: START + 3_600_000,
  own: false,
  ...over,
});

const detail = (over: Partial<SessionDetail> = {}): SessionDetail => ({
  id: ID,
  person: person(),
  own: false,
  private: false,
  gym: 'sst',
  day: '2026-12-01',
  startAt: START,
  minutes: 102,
  sends: 7,
  flashes: 2,
  hardest: 'V5',
  piecesTaken: ['w15', 'g20'],
  pieceNames: ['Comp Wall 15', 'Geo 20'],
  climbs: [
    { ascentId: 'a1', climbId: 'c1', clipId: null, at: START, grade: 'V5', hold: 'Purple', holdHex: '#7F0F7E', wall: 'Comp Wall 15', flash: true, scored: true, reason: null },
    { ascentId: 'a2', climbId: 'c2', clipId: null, at: START + 60_000, grade: 'V4', hold: 'Red', holdHex: null, wall: 'Geo 20', flash: false, scored: true, reason: null },
  ],
  reactions: { counts: { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: 4 }, mine: ['RESPECT'] },
  comments: [comment(), comment({ id: 'c2', author: person({ userId: 'u-me', name: 'Boodnik' }), body: 'Taking Geo 20 back tomorrow.', own: true })],
  ...over,
});

/** Signed in as Boodnik (u-me), so the safety menus know who "you" are. */
const client = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  qc.setQueryData([...ME_KEY, DEFAULT_GYM], { id: 'u-me', displayName: 'Boodnik', profileComplete: true, crewId: null } as Me);
  return qc;
};

function render(data: SessionDetail | null, qc = client(), focusComment = false) {
  qc.setQueryData(sessionDetailKey(ID), data);
  return renderToStaticMarkup(
    <QueryClientProvider client={qc}>
      <SessionView id={ID} go={() => {}} focusComment={focusComment} />
    </QueryClientProvider>,
  );
}

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('SessionView', () => {
  it('shows who and where, the title, the stats, the climbs and the comments', () => {
    const html = render(detail());
    const t = text(html);
    expect(t).toContain('Lena K.');
    expect(t).toContain('Tue 1 Dec · 6:12 PM · Silver Street');
    expect(t).toContain('Took Comp Wall 15 and Geo 20');
    for (const [label, value] of [['Time at the gym', '1h 42m'], ['Sends', '7'], ['Flashes', '2'], ['Hardest', 'V5'], ['Walls taken', '2']])
      expect(t).toContain(`${label} ${value}`);
    expect(t).toContain('2 climbs');
    expect([...html.matchAll(/data-session-climb="([^"]+)"/g)].map((m) => m[1])).toEqual(['a1', 'a2']);
    expect(html).toContain('background:#7F0F7E'); // the climb's own hold colour
    expect(html).toContain('background:#FC0D1B'); // no holdHex: Red from the hold name
    expect(t).toContain('Comp Wall 15 , purple Flash');
    expect(t).toContain('2 comments');
    expect(t).toContain('That Comp Wall 15 heel is brutal. Nice.');
    expect(t).toContain('You');
    expect(t).toContain('Taking Geo 20 back tomorrow.');
    expect(html).toContain('placeholder="Add a comment"');
    expect(html).toContain(`maxLength="500"`);
    expect(html).toContain('data-respect=');
    expect(t).toContain('4 gave respect');
    expect(html).toContain('aria-label="Share this session"');
  });

  it('a climb with a clip gets a Watch beta button, only while beta is on', () => {
    const withClip = detail({ climbs: detail().climbs.map((c, i) => (i === 0 ? { ...c, clipId: 'b1' } : c)) });
    const on = client();
    on.setQueryData(BETA_STATUS_KEY, true);
    const html = render(withClip, on);
    expect(html).toContain('aria-label="Watch beta, V5 Comp Wall 15"');
    expect(html.match(/data-session-beta=/g)?.length).toBe(1);
    const off = client();
    off.setQueryData(BETA_STATUS_KEY, false);
    expect(render(withClip, off)).not.toContain('data-session-beta');
  });

  it('leaves Time at the gym out with no check-in', () => {
    const t = text(render(detail({ minutes: null })));
    expect(t).not.toContain('Time at the gym');
    expect(t).toContain('Sends 7');
  });

  it("offers Report and Block on someone else's session, the private switch on your own", () => {
    expect(render(detail())).toContain('aria-label="More for Lena K."');
    const own = render(detail({ own: true, person: person({ userId: 'u-me', name: 'Boodnik', followable: false, following: false }) }));
    expect(own).toContain('aria-label="More for this session"');
    expect(own).not.toContain('aria-label="More for Lena K."');
  });

  it('shows your unscored sends with their reason', () => {
    const climbs = [
      ...detail().climbs,
      { ascentId: 'a3', climbId: 'c3', clipId: null, at: START, grade: 'V3', hold: 'Blue', holdHex: null, wall: 'Arch 2', flash: false, scored: false, reason: 'outside_hours' as const },
    ];
    const t = text(render(detail({ own: true, climbs })));
    expect(t).toContain('3 climbs');
    expect(t).toContain('Not scored: outside hours');
  });

  it('a game-off send reads like any send: no Not scored wording, no muted row, the try note shows', () => {
    const climbs = [
      { ascentId: 'a3', climbId: 'c3', clipId: null, at: START, grade: 'V3', hold: 'Blue', holdHex: null, wall: 'Arch 2', flash: false, scored: false, reason: 'game_off' as const, sentOnTry: 3 },
    ];
    const html = render(detail({ own: true, climbs }));
    const t = text(html);
    expect(t).not.toContain('Not scored');
    expect(t).not.toContain('territory game is off');
    expect(t).toContain('3rd try');
    expect(html).not.toContain('text-fg-muted">V3');
  });

  it('shows your private note under the send, to its owner', () => {
    const climbs = detail().climbs.map((c, i) => ({ ...c, note: i === 0 ? 'Left heel, then dyno.' : null }));
    const html = render(detail({ own: true, climbs }));
    expect(html).toContain('data-session-note');
    expect(text(html)).toContain('Left heel, then dyno.');
    expect(html.match(/data-session-note/g)).toHaveLength(1);
  });

  it('shows your tries and which try each send was', () => {
    const climbs = detail().climbs.map((c, i) => ({ ...c, flash: false, sentOnTry: i === 0 ? 4 : null }));
    const t = text(render(detail({ own: true, tries: 9, climbs })));
    expect(t).toContain('Tries 9');
    expect(t).toContain('Comp Wall 15 , purple 4th try');
  });

  it('a day with only tries: the tries, and no climbs list', () => {
    const html = render(detail({ own: true, tries: 6, sends: 0, flashes: 0, hardest: null, piecesTaken: [], pieceNames: [], climbs: [] }));
    const t = text(html);
    expect(t).toContain('Tries 6');
    expect(t).toContain('Sends 0');
    expect(html).not.toContain('data-session-climbs');
    expect(t).not.toContain('0 climbs');
  });

  it('no Tries stat on someone else\'s session', () => {
    expect(text(render(detail()))).not.toContain('Tries');
  });

  it('marks your own private session "Private" with the note, and has no Respect or comment field', () => {
    const html = render(detail({ own: true, private: true, comments: [], reactions: { counts: { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: 0 }, mine: [] } }));
    const t = text(html);
    expect(t).toContain('Private');
    expect(t).toContain(PRIVATE_NOTE);
    expect(html).not.toContain('data-respect=');
    expect(html).not.toContain('data-comment-composer');
    expect(html).not.toContain('Add a comment');
  });

  it("says a session that isn't there isn't available, with a way back to Feed", () => {
    const html = render(null);
    expect(text(html)).toContain("This session isn't available.");
    expect(html).toContain('href="/feed"');
    expect(html).not.toContain('data-session-share');
  });

  it('opens with the field focused from the Comment button', () => {
    expect(render(detail(), client(), true)).toMatch(/<input[^>]*autofocus/i);
    expect(render(detail(), client(), false)).not.toMatch(/<input[^>]*autofocus/i);
  });
});

describe('comments', () => {
  it('posts a comment and shows it under the others', async () => {
    const posted = comment({ id: 'c3', author: person({ userId: 'u-me', name: 'Boodnik' }), body: 'Nice one', own: true, at: START + 7_200_000 });
    fetchMock.mockImplementation(async () => json(posted, 201));
    const qc = client();
    qc.setQueryData(sessionDetailKey(ID), detail());
    await addComment(qc, ID, 'Nice one');
    expect(fetchMock).toHaveBeenCalledWith('/api/sessions/u-lena/sst/2026-12-01/comments', expect.objectContaining({ method: 'POST' }));
    const sent = JSON.parse((fetchMock.mock.calls[0] as [string, RequestInit])[1].body as string);
    expect(sent).toEqual({ id: expect.stringMatching(/^[0-9a-f-]{36}$/), body: 'Nice one' });
    expect(qc.getQueryData<SessionDetail>(sessionDetailKey(ID))!.comments.map((c) => c.id)).toEqual(['c1', 'c2', 'c3']);
    const t = text(render(qc.getQueryData<SessionDetail>(sessionDetailKey(ID))!, qc));
    expect(t).toContain('3 comments');
    expect(t).toContain('Nice one');
  });

  it('says why a post failed', async () => {
    fetchMock.mockImplementation(async () => json({ error: 'rate_limited' }, 429));
    const err = await addComment(client(), ID, 'again').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(commentError(err)).toBe('Too many comments. Try again in a bit.');
    expect(commentError(new ApiError(500, 'failed'))).toBe('Couldn’t post. Try again.');
    expect(commentError(new ApiError(400, 'comment_not_allowed'))).toBe("That comment can't be posted. Change the wording and try again.");
    expect(commentError(new TypeError('offline'))).toBe('Couldn’t post. Try again.');
  });

  it('a post retried after a lost answer sends the same id, so it posts once; the next comment gets a new one', async () => {
    const posted = comment({ id: 'c9', author: person({ userId: 'u-me', name: 'Boodnik' }), body: 'Sent it', own: true, at: START });
    fetchMock.mockImplementationOnce(async () => {
      throw new TypeError('offline');
    });
    fetchMock.mockImplementation(async () => json(posted, 200)); // 200: the server's replay of the stored comment
    const qc = client();
    qc.setQueryData(sessionDetailKey(ID), detail());
    await expect(addComment(qc, ID, 'Sent it')).rejects.toThrow('offline');
    await addComment(qc, ID, 'Sent it');
    await addComment(qc, ID, 'Sent it');
    const ids = fetchMock.mock.calls.map((c) => JSON.parse((c as [string, RequestInit])[1].body as string).id);
    expect(ids[1]).toBe(ids[0]);
    expect(ids[2]).not.toBe(ids[1]);
    expect(qc.getQueryData<SessionDetail>(sessionDetailKey(ID))!.comments.filter((c) => c.id === 'c9')).toHaveLength(1);
  });

  it('deletes a comment and drops it from the page', async () => {
    fetchMock.mockImplementation(async () => new Response(null, { status: 204 }));
    const qc = client();
    qc.setQueryData(sessionDetailKey(ID), detail());
    await removeComment(qc, ID, 'c2');
    expect(fetchMock).toHaveBeenCalledWith('/api/comments/c2', expect.objectContaining({ method: 'DELETE' }));
    expect(qc.getQueryData<SessionDetail>(sessionDetailKey(ID))!.comments.map((c) => c.id)).toEqual(['c1']);
  });

  it("offers Delete on your own comment and Report on someone else's", () => {
    expect(commentActions({ own: true }, false)).toEqual(['Delete']);
    expect(commentActions({ own: false }, false)).toEqual(['Report comment', 'Block', 'Report climber']);
    // The session's owner may delete any comment on it.
    expect(commentActions({ own: false }, true)).toEqual(['Delete', 'Report comment', 'Block', 'Report climber']);
    const html = render(detail());
    expect(html).toContain(`aria-label="More for your comment"`);
    expect(html).toContain(`aria-label="More for Sam R.&#x27;s comment"`);
  });
});

describe('loading a session', () => {
  it('reads a 404 as not available', async () => {
    fetchMock.mockImplementation(async () => json({ error: 'not_found' }, 404));
    await expect(fetchSessionDetail(ID)).resolves.toBeNull();
    expect(fetchMock).toHaveBeenCalledWith('/api/sessions/u-lena/sst/2026-12-01', expect.anything());
  });

  it("doesn't ask for an id that isn't a session", async () => {
    await expect(fetchSessionDetail('nonsense')).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('parses the page data', async () => {
    fetchMock.mockImplementation(async () => json(detail()));
    expect((await fetchSessionDetail(ID))?.sends).toBe(7);
  });

  it('gets the id back from the address the feed links to', async () => {
    const root = createRootRoute();
    const page = createRoute({ getParentRoute: () => root, path: '/session/$id' });
    const router = createRouter({ routeTree: root.addChildren([page]), history: createMemoryHistory({ initialEntries: [sessionPath(ID)] }) });
    await router.load();
    const params = router.state.matches[router.state.matches.length - 1]!.params as { id: string };
    expect(idFromParam(params.id)).toBe(ID);
    expect(idFromParam('u-lena%3Asst%3A2026-12-01')).toBe(ID);
  });
});

describe('formatting', () => {
  it('reads the start in the gym timezone', () => {
    expect(startLabel(START)).toBe('Tue 1 Dec · 6:12 PM');
  });

  it('writes time at the gym as hours and minutes', () => {
    expect(duration(102)).toBe('1h 42m');
    expect(duration(48)).toBe('48m');
    expect(duration(120)).toBe('2h');
  });

  it('takes ?comment=1 however the router parses it', () => {
    for (const v of [true, 1, '1', 'true']) expect(commentFromSearch({ comment: v })).toBe(true);
    expect(commentFromSearch({})).toBe(false);
  });
});

describe('the send menu', () => {
  it('your own rows carry the ⋯, a viewer\'s rows do not', () => {
    const own = render(detail({ own: true, person: person({ userId: 'u-me', name: 'Boodnik', followable: false, following: false }) }));
    expect(own.match(/aria-label="More for this send"/g)?.length).toBe(2);
    expect(render(detail())).not.toContain('More for this send');
  });
});

describe('a spray send on the session page (S5)', () => {
  const spray = (over: Partial<SessionDetail['climbs'][number]> = {}): SessionDetail['climbs'][number] => ({
    ascentId: 'spray:l1', climbId: 'prob 1', clipId: null, at: START, grade: 'V5', hold: '', holdHex: null, wall: 'Spray wall · Steep', flash: false, scored: true, reason: null, spray: { problemId: 'prob 1', problemAvailable: true }, ...over,
  });
  const own = (climbs: SessionDetail['climbs']) => render(detail({ own: true, person: person({ userId: 'u-me', name: 'Boodnik', followable: false, following: false }), climbs, sends: climbs.length }));
  it('shows the server label, a link to the problem, no hold dot and no menu', () => {
    for (const html of [render(detail({ climbs: [spray()] })), own([spray()])]) {
      expect(text(html)).toContain('V5');
      expect(text(html)).toContain('Spray wall · Steep');
      expect(html).toContain('href="/spray/problem/prob%201"');
      expect(html).toContain('aria-label="V5 on Spray wall · Steep, open the problem"');
      expect(html).not.toContain('data-ascent-menu');
      expect(html).not.toMatch(/size-2 shrink-0 rounded-full/);
    }
  });
  it('a problem that is gone, hidden or held shows the row with no link', () => {
    const html = render(detail({ climbs: [spray({ spray: { problemId: 'prob 1', problemAvailable: false } })] }));
    expect(text(html)).toContain('Spray wall · Steep');
    expect(html).not.toContain('open the problem');
    expect(html).not.toContain('/spray/problem/');
  });
  it('shows the problem name, with the wall under it and both in the link name', () => {
    const html = render(detail({ climbs: [spray({ problemName: 'Night Shift' })] }));
    expect(text(html)).toContain('Night Shift');
    expect(text(html)).toContain('Spray wall · Steep');
    expect(html).toContain('aria-label="V5 Night Shift on Spray wall · Steep, open the problem"');
    const gone = render(detail({ climbs: [spray({ problemName: null, spray: { problemId: 'prob 1', problemAvailable: false } })] }));
    expect(text(gone)).toContain('Spray wall · Steep');
  });
  it('the link is a 44 px target with the focus ring', () => {
    const a = render(detail({ climbs: [spray()] })).match(/<a [^>]*open the problem[^>]*>/)?.[0] ?? '';
    expect(a).toContain('min-h-11');
    expect(a).toContain('focus-visible:outline-2');
  });
  it('is never marked not scored', () => {
    expect(text(render(detail({ climbs: [spray()] })))).not.toContain('Not scored');
  });
  it('a climb with no spray field is unchanged', () => {
    const html = own(detail().climbs);
    expect(html).toContain('data-ascent-menu');
    expect(html).not.toContain('open the problem');
  });
});

// Moved from the retired sessions/SessionSheetPage.test.tsx: the old page (switch off) drops its own chrome in a sheet.
describe('the old session page inside a sheet', () => {
  const view = (inSheet: boolean) => {
    const qc = client();
    qc.setQueryData(sessionDetailKey(ID), detail());
    return renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <SheetContext.Provider value={{ inSheet, close: () => {} }}>
          <SessionView id={ID} go={() => {}} back={<button type="button">Back</button>} />
        </SheetContext.Provider>
      </QueryClientProvider>,
    );
  };

  it('drops the app bar, back button and share in a sheet', () => {
    const html = view(true);
    expect(html).not.toContain('grid-cols-[3rem_1fr_3rem]'); // the Frame's app bar
    expect(html).not.toContain('>Back<');
    expect(html).toContain(`data-session-page="${ID}"`);
  });

  it('keeps them outside one', () => {
    const html = view(false);
    expect(html).toContain('grid-cols-[3rem_1fr_3rem]');
    expect(html).toContain('>Back<');
    expect(html).toContain('data-session-share');
  });
});
