import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DEFAULT_GYM, type CrewInvite, type CrewMonth, type Me } from '@vekt/shared';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ApiError, ME_KEY } from '../session';
import { CrewGoalPage, CrewHead, CrewPage, CrewRow } from './CrewPage';
import { crewInviteKey, CREW_MONTH_KEY } from './useCrewMonth';

const ME = { id: 'u-me', displayName: 'Mathew', profileComplete: true, crewId: 'c1' } as Me;
const member = (displayName: string, ink: CrewMonth['members'][number]['ink'], days: number, lastDay: string | null, you = false) => ({ userId: you ? 'u-me' : `u-${displayName}`, displayName, ink, you, days, lastDay });
const CREW: CrewMonth = {
  id: 'c1',
  name: 'Slab Club',
  inviteCode: 'ABC234',
  today: '2026-12-29',
  month: '2026-12',
  over: false,
  goal: 40,
  reachedOn: null,
  size: 5,
  members: [
    member('Maya', 'blue', 11, '2026-12-29'),
    member('Mathew', 'pink', 8, '2026-12-26', true),
    member('Dre', 'green', 6, '2026-12-28'),
    member('Sam', 'sunflower', 6, '2026-12-27'),
    member('Ines', 'burgundy', 4, '2026-12-23'),
  ],
  next: { month: '2027-01', pace: null, goal: null },
};
const NAV = { onGoal: () => {}, onPerson: () => {}, onLeft: () => {} };

const client = (crew?: CrewMonth | null, me: Me | null = ME) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  qc.setQueryData([...ME_KEY, DEFAULT_GYM], me);
  if (crew !== undefined) qc.setQueryData(CREW_MONTH_KEY, crew);
  return qc;
};
const fail = (qc: QueryClient, key: readonly unknown[], error: Error) => {
  // The failure as the open sheet holds it: a server render would otherwise read it as loading again.
  qc.setQueryDefaults(key, { retryOnMount: false });
  qc.getQueryCache().build(qc, { queryKey: key }).setState({ status: 'error', error, fetchStatus: 'idle' } as never);
  return qc;
};
const render = (node: ReactNode, qc: QueryClient) => renderToStaticMarkup(<QueryClientProvider client={qc}>{node}</QueryClientProvider>);
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim();
const page = (over: Partial<CrewMonth> = {}) => render(<CrewPage {...NAV} />, client({ ...CREW, ...over }));
const parts = (html: string) => [...html.matchAll(/data-part="(\d+)" style="flex:(\d+);background:(#\w+)"/g)].map((m) => [m[1], m[2], m[3]]);

describe('the crew page', () => {
  it('shows a running goal, a part of the bar per climber, and a row each', () => {
    const html = page();
    const t = text(html);
    expect(t).toContain('Climb 40 days together 35 of 40 5 left Ends Thu M Maya Climbed today 11 days Y You Climbed Sat, Dec 26 8 days D Dre Climbed yesterday 6 days');
    expect(parts(html)).toEqual([['11', '11', '#4C70FF'], ['8', '8', '#FF4FA3'], ['6', '6', '#2DBD5C'], ['6', '6', '#FFD02E'], ['4', '4', '#A270FF']]);
    expect(html).toContain('data-rest="5"');
    expect(t).toMatch(/Invite 3 places left January goal Choose Leave crew$/);
  });

  it('opens another climber from their row, not yourself', () => {
    const html = page();
    expect(html).toMatch(/<button[^>]*data-crew-member="u-Maya"/);
    expect(html).toMatch(/<div data-crew-member="u-me"/);
  });

  it('fills the bar once reached, and the number may pass the goal', () => {
    const html = page({ goal: 30, reachedOn: '2026-12-27' });
    expect(text(html)).toContain('Climb 30 days together 35 of 30 Reached Sun, Dec 27');
    expect(html).not.toContain('data-rest');
  });

  it('says the month is over, with what was missing', () => {
    const t = text(page({ over: true, today: '2027-01-02' }));
    expect(t).toContain('35 of 40 5 left Ended Thu, Dec 31');
  });

  it('with no goal names the month and counts its days, with no end and nothing left', () => {
    const html = page({ goal: null });
    expect(text(html)).toMatch(/^December 35 days M Maya/);
    expect(html).not.toContain('data-rest');
    expect(text(html)).not.toContain('End');
  });

  it('lists only who climbed, and everybody when nobody has', () => {
    const [maya, me, ...rest] = CREW.members;
    const none = rest.map((m) => ({ ...m, days: 0, lastDay: null }));
    expect([...page({ members: [maya!, me!, ...none] }).matchAll(/data-crew-member/g)]).toHaveLength(2);
    const html = page({ members: CREW.members.map((m) => ({ ...m, days: 0, lastDay: null })) });
    expect([...html.matchAll(/data-crew-member/g)]).toHaveLength(5);
    expect(text(html)).toContain('0 of 40 40 left Ends Thu M Maya Y You D Dre');
    expect(text(page({ goal: null, members: none }))).toMatch(/^December 0 days D Dre/);
  });

  it('alone: places to fill and no goal to choose yet; full: no invite', () => {
    const alone = page({ goal: null, size: 1, members: [CREW.members[1]!] });
    expect(text(alone)).toContain('Invite 7 places left Leave crew');
    expect(alone).not.toContain('data-row="crew-goal"');
    const full = page({ size: 8, next: { month: '2027-01', pace: 2, goal: 64 } });
    expect(full).not.toContain('data-row="crew-invite"');
    expect(text(full)).toContain('January goal 64 days');
    expect(text(page({ size: 7 }))).toContain('Invite 1 place left');
  });

  it('cuts long names off', () => {
    const name = 'Wwwwwwwwwwwwwwwwwwwwwwww';
    expect(page({ members: [member(name, 'blue', 3, '2026-12-29')] })).toMatch(new RegExp(`class="block truncate [^"]*">${name}<`));
    const qc = client({ ...CREW, name });
    expect(render(<CrewRow />, qc)).toMatch(new RegExp(`class="block max-w-\\[170px\\] truncate">${name}<`));
    expect(render(<CrewHead goal={false} onBack={() => {}} onClose={() => {}} />, qc)).toMatch(new RegExp(`truncate">${name}<`));
  });

  it('is quiet while it loads, also over the month of another crew, and offers Try again when it fails', () => {
    expect(text(render(<CrewPage {...NAV} />, client()))).toBe('Loading.');
    const other = client();
    other.setQueryData(CREW_MONTH_KEY, { ...CREW, id: 'c0' }, { updatedAt: 1 });
    expect(text(render(<CrewPage {...NAV} />, other))).toBe('Loading.');
    expect(text(render(<CrewPage {...NAV} />, fail(client(), CREW_MONTH_KEY, new Error('500'))))).toBe("Couldn't load your crew. Try again");
  });
});

describe('the row on You and the header', () => {
  it('has the crew or a way to start one', () => {
    expect(text(render(<CrewRow />, client(CREW)))).toBe('Crew Slab Club');
    expect(text(render(<CrewRow />, client(undefined, { ...ME, crewId: null })))).toBe('Crew Start one');
    expect(render(<CrewRow />, client(CREW))).toContain('data-row="you-crew"');
  });
  it('names the crew, the goal, or just Crew', () => {
    const head = (goal: boolean, qc: QueryClient) => text(render(<CrewHead goal={goal} onBack={() => {}} onClose={() => {}} />, qc));
    expect(head(false, client(CREW))).toBe('Slab Club');
    expect(head(true, client(CREW))).toBe('January goal');
    expect(head(false, client(undefined, { ...ME, crewId: null }))).toBe('Crew');
  });
});

describe('the goal page', () => {
  it('has the three paces with their days, twice a week first', () => {
    const html = render(<CrewGoalPage onDone={() => {}} />, client(CREW));
    expect(text(html)).toBe('How often will each of you climb? You can change this until Fri, Jan 1. Once a week 20 days Twice a week 40 days 3 times a week 60 days Set goal');
    expect(html).toMatch(/data-row="pace-2" aria-pressed="true"/);
  });
  it('starts on the pace that is set', () => {
    const html = render(<CrewGoalPage onDone={() => {}} />, client({ ...CREW, next: { month: '2027-01', pace: 3, goal: 60 } }));
    expect(html).toMatch(/data-row="pace-3" aria-pressed="true"/);
    expect(html).toMatch(/data-row="pace-2" aria-pressed="false"/);
  });
});

describe('no crew', () => {
  const NONE = { ...ME, crewId: null } as Me;
  const SEES = 'Your crew sees your name, what you sent and on which days, even if your account is private. Private sessions stay private.';
  const invited = (invite: CrewInvite) => {
    const qc = client(undefined, NONE);
    qc.setQueryData(crewInviteKey('ABC234'), invite);
    return render(<CrewPage code="ABC234" {...NAV} />, qc);
  };
  const refused = (error: Error) => text(render(<CrewPage code="ABC234" {...NAV} />, fail(client(undefined, NONE), crewInviteKey('ABC234'), error)));

  it('says what a crew sees before either button', () => {
    const html = render(<CrewPage {...NAV} />, client(undefined, NONE));
    const t = text(html);
    expect(t.indexOf(SEES)).toBeGreaterThan(-1);
    expect(t.indexOf(SEES)).toBeLessThan(t.indexOf('Create'));
    expect([...html.matchAll(/data-crew-form="(\w+)"/g)].map((m) => m[1])).toEqual(['start', 'join']);
    expect(html).toMatch(/<input[^>]*text-\[17px\]/); // under 16 px iOS zooms the page
  });

  it('asks before joining from a link, with one Join and a way to the forms', () => {
    const html = invited({ name: 'Slab Club', climbers: 4, full: false });
    expect(text(html)).toBe(`Join Slab Club? 4 climbers ${SEES} Start or join another crew Join`);
    expect(html).not.toContain('data-crew-form');
  });

  it('says why a link does not work, over the forms', () => {
    const full = invited({ name: 'Slab Club', climbers: 8, full: true });
    expect(text(full)).toMatch(/^Slab Club is full, 8 of 8\./);
    expect(full).toContain('data-crew-form="join"');
    expect(refused(new ApiError(404, 'invite_not_found'))).toMatch(/^No crew has that code\..*Start a crew/);
    expect(refused(new ApiError(429, 'rate_limited'))).toMatch(/^Too many tries\. Wait an hour\..*Start a crew/);
    expect(refused(new TypeError('offline'))).toMatch(/^Couldn't load the invite\. Try again.*Start a crew/);
  });

  it('shows your own crew when you have one, whatever the link', () => {
    expect(text(render(<CrewPage code="ZZZ999" {...NAV} />, client(CREW)))).toContain('Climb 40 days together');
  });

  it('signed out or unfinished, says what to do first', () => {
    expect(text(render(<CrewPage code="ABC234" {...NAV} />, client(undefined, null)))).toBe('Sign in to join this crew. Sign in');
    expect(text(render(<CrewPage {...NAV} />, client(undefined, null)))).toBe('Sign in to see your crew. Sign in');
    expect(text(render(<CrewPage code="ABC234" {...NAV} />, client(undefined, { ...NONE, profileComplete: false })))).toBe('Finish your profile to join this crew. Finish profile');
  });
});
