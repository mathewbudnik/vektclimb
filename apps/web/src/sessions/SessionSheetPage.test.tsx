import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DEFAULT_GYM, type Me, type SessionDetail } from '@vekt/shared';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SheetContext } from '../design/sheetContext';
import { ME_KEY } from '../session';
import { SessionView } from './SessionPage';
import { SessionBody, SessionHeader, sessionWhen } from './SessionSheetPage';
import { sessionDetailKey } from './useSessionDetail';

vi.mock('../gym/useGameOn', () => ({ useGameOn: () => true }));

beforeEach(() => vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 }))));
afterEach(() => vi.unstubAllGlobals());

const ID = 'u-lena:sst:2026-12-01';
// Tue 1 Dec 2026, 6:12 PM in Houston (UTC-6).
const START = Date.UTC(2026, 11, 2, 0, 12);

const climb = (over: Partial<SessionDetail['climbs'][number]>): SessionDetail['climbs'][number] => ({
  ascentId: 'a1',
  climbId: 'c1',
  clipId: null,
  at: START,
  grade: 'V5',
  hold: 'Purple',
  holdHex: '#7F0F7E',
  wall: 'Comp Wall 15',
  flash: true,
  scored: true,
  reason: null,
  ...over,
});

const detail = (over: Partial<SessionDetail> = {}): SessionDetail => ({
  id: ID,
  person: { userId: 'u-lena', name: 'Lena K.', ink: 'teal', grade: 'V6', followable: true, following: true },
  own: false,
  private: false,
  gym: 'sst',
  day: '2026-12-01',
  startAt: START,
  minutes: 102,
  sends: 3,
  flashes: 1,
  hardest: 'V5',
  piecesTaken: [],
  pieceNames: [],
  climbs: [
    climb({}),
    climb({ ascentId: 'a2', grade: 'V4', hold: 'Red', holdHex: null, wall: 'Geo 20', flash: false, sentOnTry: 3 }),
    climb({ ascentId: 'a3', grade: 'V3', hold: 'Black', holdHex: null, wall: 'Pearl 2', flash: false, scored: false, reason: 'stale' }),
    climb({ ascentId: 'a4', grade: 'V6', hold: 'Spray', holdHex: null, wall: 'Spray wall', flash: false, spray: { problemId: 'p1', problemAvailable: true }, problemName: 'Night Shift' }),
  ],
  reactions: { counts: { SEND: 1, BURL: 0, CLEAN: 0, RESPECT: 4 }, mine: [] },
  comments: [],
  ...over,
});

const client = (d: SessionDetail | null, me: Me | null = { id: 'u-me', displayName: 'Mathew', profileComplete: true, crewId: null } as Me) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  qc.setQueryData([...ME_KEY, DEFAULT_GYM], me);
  qc.setQueryData(sessionDetailKey(ID), d);
  return qc;
};
const render = (node: ReactNode, qc: QueryClient) => renderToStaticMarkup(<QueryClientProvider client={qc}>{node}</QueryClientProvider>);
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');

describe('session sheet', () => {
  it('heads with the day, the gym, the start time and the time at the gym', () => {
    const html = render(<SessionHeader id={ID} onClose={() => {}} />, client(detail()));
    expect(html).toContain('<h2 class="type-title truncate">'); // a page title, as the climb and gym sheets have
    const t = text(html);
    expect(t).toContain('Tuesday, Dec 1 Silver Street · 6:12 PM · 1h 42m');
    expect(sessionWhen({ gym: 'memorial', startAt: START, minutes: null })).toBe('Memorial City · 6:12 PM');
  });

  it('reads the day and gym from the id before the session is in, shorter beside Back', () => {
    const qc = new QueryClient();
    expect(text(render(<SessionHeader id={ID} onClose={() => {}} />, qc))).toContain('Tuesday, Dec 1 Silver Street');
    expect(text(render(<SessionHeader id={ID} onBack={() => {}} onClose={() => {}} />, qc))).toContain('Tue, Dec 1 Silver Street');
  });

  it('lists the climbs as rows, each grade in a squircle of its hold colour', () => {
    const html = render(<SessionBody id={ID} />, client(detail()));
    const t = text(html);
    expect(t).toContain('4 climbs');
    expect([...html.matchAll(/data-sheet-climb="([^"]+)"/g)].map((m) => m[1])).toEqual(['a1', 'a2', 'a3', 'a4']);
    expect(t).toContain('V5 Comp Wall 15 Flash');
    expect(t).toContain('V4 Geo 20 3rd try');
    expect(t).toContain('V3 Pearl 2 Not scored');
    // A black hold gets a light edge on the dark sheet.
    expect(html).toMatch(/data-sheet-climb="a3".*?box-shadow:inset 0 0 0 1px/);
    // A spray send: the problem's name over its wall, no hold colour.
    expect(t).toContain('V6 Night Shift Spray wall');
    expect(html).toMatch(/data-sheet-climb="a4".*?style="background:rgb\(255 255 255 \/ 0.14\)/);
    // The Red send has no hex of its own: Plastic's red, on the map's palette.
    expect(html).toMatch(/data-sheet-climb="a2".*?style="background:oklch/);
  });

  it('counts fist bumps and offers one, filled until given', () => {
    const html = render(<SessionBody id={ID} />, client(detail()));
    expect(text(html)).toContain('Sends 3 Flashes 1 Hardest V5 Fist bumps 5');
    expect(html).toMatch(/data-control="fist-bump"[^>]*class="vekt-glass vekt-glass-fill/);
    const given = render(<SessionBody id={ID} />, client(detail({ reactions: { counts: { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: 5 }, mine: ['RESPECT'] } })));
    expect(text(given)).toContain('Fist bumped');
    expect(given).toMatch(/data-control="fist-bump"[^>]*class="vekt-glass  /);
  });

  it("opens the climber's profile from their row, never your own", () => {
    expect(render(<SessionBody id={ID} onClimber={() => {}} />, client(detail()))).toContain('data-row="person"');
    const mine = render(<SessionBody id={ID} onClimber={() => {}} />, client(detail({ own: true, person: { userId: 'u-me', name: 'Mathew', ink: null, grade: null, followable: false, following: false } })));
    expect(mine).not.toContain('data-row="person"');
    expect(mine).not.toContain('data-control="fist-bump"');
  });

  it('keeps a private session private: no fist bumps', () => {
    const t = text(render(<SessionBody id={ID} />, client(detail({ own: true, private: true }))));
    expect(t).toContain('Private. Hidden from the feed.');
    expect(t).not.toContain('Fist bump');
  });

  it('says a missing session is not available, and asks a signed-out climber to sign in', () => {
    expect(text(render(<SessionBody id={ID} />, client(null)))).toContain("This session isn't available.");
    expect(text(render(<SessionBody id={ID} />, client(detail(), null)))).toContain('Sign in to see this session. Sign in');
  });
});

describe('the old session page inside a sheet', () => {
  const view = (inSheet: boolean) =>
    render(
      <SheetContext.Provider value={{ inSheet, close: () => {} }}>
        <SessionView id={ID} go={() => {}} back={<button type="button">Back</button>} />
      </SheetContext.Provider>,
      client(detail()),
    );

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
