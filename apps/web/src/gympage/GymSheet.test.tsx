import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { GymHours, GymNewsItem, GymPage } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clock, openLine, weekRows } from './hours';

const noop = () => {};
type Q = { isPending: boolean; isError: boolean; data: GymPage | null | undefined; error: unknown; refetch: () => void };
let q: Q;
let me: { isPending: boolean; isError: boolean; data: { id: string; profileComplete: boolean } | null | undefined };
let spray: { isPending: boolean; isError: boolean; data: unknown };
const sprayCalls = vi.fn();
let follow: { follow: () => void; busy: boolean; error: string };

vi.mock('./useGymPage', () => ({ useGymPage: () => q, useFollowGym: () => follow }));
vi.mock('../spray/useSpray', () => ({
  useSprayList: (slug: string) => {
    sprayCalls(slug);
    return spray;
  },
  useSprayActions: () => ({}),
}));
vi.mock('../session', async (orig) => ({ ...(await orig<typeof import('../session')>()), useMe: () => me }));

const { GymSheetBody, GymSheetHeader } = await import('./GymSheetParts');

const SST: GymHours = {
  timezone: 'America/Chicago',
  days: { mon: ['06:00', '23:00'], tue: ['06:00', '23:00'], wed: ['06:00', '23:00'], thu: ['06:00', '23:00'], fri: ['06:00', '23:00'], sat: ['08:00', '22:00'], sun: ['08:00', '20:00'] },
};
// 2026-12-14 is a Monday; Chicago is UTC-6 in December.
const chicago = (day: number, h: number, m = 0) => Date.UTC(2026, 11, day, h + 6, m);

describe('hours', () => {
  it('says times the way people do', () => {
    expect(clock('06:00')).toBe('6 am');
    expect(clock('23:30')).toBe('11:30 pm');
    expect(clock('12:00')).toBe('12 pm');
    expect(clock('00:00')).toBe('12 am');
  });
  it('runs days with the same hours together, and a missing day is closed', () => {
    expect(weekRows(SST.days)).toEqual([
      { days: 'Mon–Fri', hours: '6 am – 11 pm' },
      { days: 'Sat', hours: '8 am – 10 pm' },
      { days: 'Sun', hours: '8 am – 8 pm' },
    ]);
    expect(weekRows({ ...SST.days, wed: undefined })).toEqual([
      { days: 'Mon–Tue', hours: '6 am – 11 pm' },
      { days: 'Wed', hours: 'Closed' },
      { days: 'Thu–Fri', hours: '6 am – 11 pm' },
      { days: 'Sat', hours: '8 am – 10 pm' },
      { days: 'Sun', hours: '8 am – 8 pm' },
    ]);
  });
  it("reads open or closed on the gym's own clock", () => {
    expect(openLine(SST, chicago(14, 5))).toBe('Opens at 6 am');
    expect(openLine(SST, chicago(14, 12))).toBe('Open until 11 pm');
    expect(openLine(SST, chicago(14, 23, 30))).toBe('Opens tomorrow at 6 am');
    expect(openLine(SST, chicago(20, 21))).toBe('Opens tomorrow at 6 am');
    expect(openLine({ ...SST, days: { ...SST.days, sun: undefined } }, chicago(20, 12))).toBe('Closed today');
    expect(openLine({ ...SST, days: { ...SST.days, tue: undefined } }, chicago(14, 23, 30))).toBe('Closed now');
    expect(openLine({ ...SST, timezone: 'Not/AZone' }, chicago(14, 12))).toBe('');
  });
});

type SetItem = Extract<GymNewsItem, { kind: 'set' }>;
const set = (over: Partial<SetItem> = {}): GymNewsItem => ({ kind: 'set', id: 'set:s1', at: Date.UTC(2026, 11, 10, 15), wallId: 'w2', wallName: 'Pearl Portside', climbs: 12, ...over });
const page = (over: Partial<GymPage> = {}): GymPage => ({
  gym: { slug: 'sst', name: 'Silver Street' },
  canPost: false,
  news: [{ kind: 'post', id: 'p1', at: Date.UTC(2026, 11, 11), body: 'Closed Monday', author: 'Sam', fromGym: false, canDelete: false }, set()],
  newThisWeek: [],
  newThisWeekTotal: 7,
  classics: [],
  following: false,
  home: false,
  hours: SST,
  ...over,
});
const ready = (data: GymPage | null | undefined): Q => ({ isPending: false, isError: false, data, error: null, refetch: noop });
const wall = (id: string, name: string, setStartedAt: number | null) => ({ id, name, setStartedAt });
const payload = {
  gym: { slug: 'sst', name: 'Silver Street' },
  walls: [wall('w1', 'Zone 13', Date.UTC(2026, 9, 18, 15)), wall('w2', 'Portside', Date.UTC(2026, 11, 10, 15)), wall('w3', 'Zone 19', null)],
  climbs: [{ id: 'c1' }, { id: 'c2' }, { id: 'c3' }],
};

function html(node: React.ReactNode) {
  const client = new QueryClient();
  client.setQueryData(['gym', 'sst'], payload);
  return renderToStaticMarkup(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
}
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ');

beforeEach(() => {
  me = { isPending: false, isError: false, data: { id: 'u1', profileComplete: true } };
  q = ready(page());
  spray = { isPending: false, isError: false, data: { canEdit: false, canAdd: false, walls: [{ id: 'sw1', name: '40° wall', angleDeg: 40, symmetric: false, status: 'published', photo: null, problemCount: 12 }] } };
  sprayCalls.mockClear();
  follow = { follow: noop, busy: false, error: '' };
});

describe('GymSheetBody', () => {
  // API down: /api/me fails, so the page query never runs and the sheet sat on its loading line for good (vis-2).
  it('says it could not load, with Try again, when who is signed in could not be read', () => {
    me = { isPending: false, isError: true, data: undefined };
    q = { ...ready(undefined), isPending: true };
    const h = html(<GymSheetBody slug="sst" go={noop} />);
    expect(text(h)).not.toContain('Loading the gym page');
    expect(text(h)).toContain("Couldn't load the gym page.");
    expect(h).toContain('data-row="retry"');
  });

  it('shows the numbers, spray walls, recent sets, hours and each wall’s last reset as kit rows', () => {
    const h = html(<GymSheetBody slug="sst" go={noop} />);
    const t = text(h);
    expect(h).toContain('data-gym-numbers');
    expect(t).toContain('3 Climbs');
    expect(t).toContain('3 Walls');
    expect(t).toContain('7 New this week');
    expect(h).toContain('data-row="spray-wall-sw1"');
    expect(t).toContain('40° wall 40° · 12 problems');
    expect(t).toContain('New set on Pearl Portside 12 climbs · 10 Dec');
    expect(t).not.toContain('Closed Monday');
    expect(h).toContain('data-row="hours-0"');
    expect(t).toContain('Mon–Fri 6 am – 11 pm');
    expect(t).toContain('Last reset');
    expect(t).toContain('Comp Wall 13 18 Oct');
    expect(t).toContain('Pearl Portside 10 Dec');
    expect(h).toContain('data-row="wall-w3"');
    expect(t).toContain('Stripped');
    expect(h.indexOf('data-row="wall-w2"')).toBeLessThan(h.indexOf('data-row="wall-w1"'));
    expect(h.indexOf('data-row="wall-w1"')).toBeLessThan(h.indexOf('data-row="wall-w3"'));
    expect(h).toContain('data-row="follow"');
    expect(h).toMatch(/data-row="follow" aria-pressed="false"/);
  });

  it('never words a wall as due, and a wall row is a fact until the host can glide to it', () => {
    const plain = html(<GymSheetBody slug="sst" go={noop} />);
    expect(text(plain)).not.toMatch(/\bdue\b|overdue|days left/i);
    // No chevron on a wall row without onWall; with it, the row has one.
    // Newest reset first: w2 (10 Dec), w1 (18 Oct), then w3 (stripped).
    const row = (h: string) => h.slice(h.indexOf('data-row="wall-w1"'), h.indexOf('data-row="wall-w3"'));
    expect(row(plain)).not.toContain('<svg');
    expect(row(html(<GymSheetBody slug="sst" go={noop} onWall={noop} />))).toContain('<svg');
  });

  it('hours, and sets and walls with nowhere to go, are facts: rows that are not buttons', () => {
    const plain = html(<GymSheetBody slug="sst" go={noop} />);
    for (const r of ['hours-0', 'wall-w1', 'set-w2']) expect(plain).toMatch(new RegExp(`<div data-row="${r}"`));
    expect(plain).not.toMatch(/<button[^>]*data-row="(hours|wall|set)-/);
    // With somewhere to glide to, sets and walls are buttons again; hours stay facts.
    const glide = html(<GymSheetBody slug="sst" go={noop} onWall={noop} />);
    expect(glide).toMatch(/<button[^>]*data-row="wall-w1"/);
    expect(glide).toMatch(/<button[^>]*data-row="set-w2"/);
    expect(glide).toMatch(/<div data-row="hours-0"/);
  });

  it('staff get Add a spray wall; a draft wall says so', () => {
    spray = { isPending: false, isError: false, data: { canEdit: true, canAdd: true, walls: [{ id: 'sw1', name: '40° wall', angleDeg: 40, symmetric: false, status: 'draft', photo: null, problemCount: 0 }] } };
    const h = html(<GymSheetBody slug="sst" go={noop} />);
    expect(h).toContain('data-row="add-spray-wall"');
    expect(text(h)).toContain('40° · Draft');
  });

  it('the home gym says so instead of Follow', () => {
    q = ready(page({ home: true }));
    const h = html(<GymSheetBody slug="sst" go={noop} />);
    expect(h).toContain('data-row="home-gym"');
    expect(h).not.toContain('data-row="follow"');
  });

  it('no recent sets and no hours: a quiet line, no Hours group', () => {
    q = ready(page({ news: [], hours: null }));
    const t = text(html(<GymSheetBody slug="sst" go={noop} />));
    expect(t).toContain('No new sets in the last 30 days.');
    expect(t).not.toContain('Hours');
  });

  it('signed out: the payload numbers and walls, a sign-in row, and no spray request', () => {
    me = { isPending: false, isError: false, data: null };
    q = { ...ready(undefined), isPending: true };
    const h = html(<GymSheetBody slug="sst" go={noop} />);
    expect(text(h)).toContain('Sign in to see the hours, recent sets and spray walls.');
    expect(h).toContain('data-row="sign-in"');
    expect(h).toContain('data-row="wall-w1"');
    expect(sprayCalls).not.toHaveBeenCalled();
  });

  it('a failed page offers Try again; an unknown gym is not available', () => {
    q = { ...ready(undefined), isError: true, error: new Error('500') };
    expect(html(<GymSheetBody slug="sst" go={noop} />)).toContain('data-row="retry"');
    expect(text(html(<GymSheetBody slug="nowhere" go={noop} />))).toContain("This gym isn't available.");
  });
});

describe('GymSheetHeader', () => {
  it('names the gym and says whether it is open now', () => {
    const t = text(html(<GymSheetHeader slug="sst" onClose={noop} now={chicago(14, 12)} />));
    expect(t).toContain('Silver Street');
    expect(t).toContain('Open until 11 pm');
  });
  it('without hours it is the name alone', () => {
    q = ready(page({ hours: null }));
    expect(html(<GymSheetHeader slug="sst" onClose={noop} />)).not.toContain('data-open-line');
  });
});
