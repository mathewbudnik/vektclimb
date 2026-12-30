import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Calendar, CalendarSend, StreakAnswer } from '@vekt/shared';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PausePage, StreakPage, StreakRow } from './StreakPage';
import { calendarKey, STREAK_KEY } from './useStreak';

const TODAY = '2026-12-29'; // a Tuesday
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(`${TODAY}T18:00:00Z`));
});
afterEach(() => void vi.useRealTimers());

const render = (node: ReactNode, answer?: Partial<StreakAnswer>, sends?: Record<string, CalendarSend[]>, month = '2026-12') => {
  const qc = new QueryClient();
  if (answer) qc.setQueryData(STREAK_KEY, { today: TODAY, days: [], paused: [], ...answer });
  if (sends) qc.setQueryData<Calendar>(calendarKey(month), { month, days: Object.entries(sends).map(([day, s]) => ({ day, sends: s })) });
  return renderToStaticMarkup(<QueryClientProvider client={qc}>{node}</QueryClientProvider>);
};
const page = (answer?: Partial<StreakAnswer>, sends?: Record<string, CalendarSend[]>) => render(<StreakPage onPause={() => {}} />, answer, sends);
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').replace(/ ([,.])/g, '$1');
/** The week column, top to bottom: what each week is, and its band. */
const weeks = (html: string) => [...html.matchAll(/data-week="([^"]+)" data-mark="([^"]+)"(?: data-band="([^"]+)")?/g)].map((m) => [m[1]!.slice(5), m[2], m[3] ?? ''].join(' ').trim());

const FIVE = ['2026-11-24', '2026-11-30', '2026-12-03', '2026-12-09', '2026-12-15', '2026-12-22', '2026-12-26'];
const send = (i: number, grade: string, hold: string | null = '#e02020', wall = 'Pearl'): CalendarSend => ({ id: `s${i}`, grade, hold, wall });

describe('the streak page', () => {
  it('shows the month, the streak and its start, the rings, the weeks and the last day climbed', () => {
    const html = page({ days: FIVE }, { '2026-12-26': [send(1, 'V5'), send(2, 'V4', '#2060e0', 'Arch')] });
    const t = text(html);
    expect(t).toContain('December 2026 Streak since Since Tue, Nov 24 5 weeks Pause');
    expect(weeks(html)).toEqual(['11-30 counted down', '12-07 counted up down', '12-14 counted up down', '12-21 counted up', '12-28 open']);
    expect(html).toContain('aria-label="Sat, Dec 26, 2 sends, hardest V5" aria-pressed="true"');
    expect(html).toContain('data-picked-day="2026-12-26"');
    expect(t).toMatch(/Sat, Dec 26 2 sends Pearl V5, red Arch V4, blue/);
    expect(t).toContain('Climb by Sun, Jan 3 to make it 6 weeks. Miss a week and the next one can save it, once every four weeks.');
    // Only climbed days are buttons.
    expect([...html.matchAll(/<button[^>]*data-day="([^"]+)"/g)].map((m) => m[1])).toEqual(FIVE.slice(1));
    // First month to this one: this is the last.
    expect(html).toMatch(/data-control="month-after"[^>]*aria-disabled="true"/);
    expect(html).not.toMatch(/data-control="month-before"[^>]*aria-disabled/);
  });

  it('draws climbed days at once, before their sends arrive', () => {
    const html = page({ days: FIVE });
    expect(html).toContain('aria-label="Sat, Dec 26, climbed"');
    expect(html).toContain('data-picked-day="2026-12-26" aria-busy="true"');
  });

  it('starts with one line, and no Pause, months or day', () => {
    const html = page({});
    expect(text(html)).toContain('Climb once this week to start a streak.');
    for (const part of ['data-control="pause"', 'data-control="month-before"', 'data-picked-day', '<button']) expect(html).not.toContain(part);
    expect(weeks(html).at(-1)).toBe('12-28 open');
  });

  it('counts the first week', () => {
    const t = text(page({ days: [TODAY] }));
    expect(t).toContain('Since Tue, Dec 29 1 week Pause');
    expect(t).toContain('This week counts.');
  });

  it('shows a pause that is on, with Resume', () => {
    const html = page({ days: FIVE, paused: ['2026-12-28', '2027-01-04'] });
    const t = text(html);
    expect(t).toContain('5 weeks Resume Paused, back on Mon, Jan 11');
    expect(weeks(html).at(-1)).toBe('12-28 paused up');
    expect(t).toContain('Paused weeks neither add to the streak nor break it.');
    // The last paused month can be opened.
    expect(html).not.toMatch(/data-control="month-after"[^>]*aria-disabled/);
  });

  it('shows a pause that starts next week, with Cancel pause', () => {
    const t = text(page({ days: [...FIVE, TODAY], paused: ['2027-01-04'] }));
    expect(t).toContain('6 weeks Cancel pause Pauses Mon, Jan 4, back on Mon, Jan 11');
  });

  it('marks a saved week and says what saved it', () => {
    const html = page({ days: FIVE.filter((d) => d !== '2026-12-09') });
    expect(weeks(html)[1]).toBe('12-07 saved up down');
    expect(text(html)).toContain('No climbing in the week of Mon, Dec 7. Climbing on Tue, Dec 15 saved the streak.');
  });

  it('leaves a missed week as an empty ring with no band, and says how to keep the streak', () => {
    const html = page({ days: FIVE.filter((d) => d < '2026-12-21') });
    expect(weeks(html).slice(2)).toEqual(['12-14 counted up', '12-21 missed', '12-28 open']);
    expect(text(html)).toContain('No climbing in the week of Mon, Dec 21. Climb by Sun, Jan 3 and the streak stays.');
  });

  it('goes back through a long history', () => {
    const days = Array.from({ length: 60 }, (_, i) => new Date(Date.parse('2025-11-10T12:00:00Z') + i * 7 * 864e5).toISOString().slice(0, 10));
    const html = page({ days });
    expect(text(html)).toContain('Since Mon, Nov 10 60 weeks');
    expect(html).not.toMatch(/data-control="month-before"[^>]*aria-disabled/);
  });

  it('keeps a day of 12 sends to one ring part per color', () => {
    const many = Array.from({ length: 12 }, (_, i) => send(i, i === 0 ? '5.10a' : 'V3', i % 2 ? '#2060e0' : null));
    const html = page({ days: FIVE }, { '2026-12-26': many });
    const day = html.slice(html.indexOf('data-day="2026-12-26"'), html.indexOf('</button>', html.indexOf('data-day="2026-12-26"')));
    expect(day.match(/<circle/g)).toHaveLength(2);
    expect(day).toMatch(/font-size="9"[^>]*>5\.10a</);
    expect(text(html)).toContain('12 sends');
  });

  it('draws a day of tries as a plain ring with no grade', () => {
    const html = page({ days: FIVE }, { '2026-12-26': [] });
    expect(html).toContain('aria-label="Sat, Dec 26, tries only"');
    expect(html).not.toContain('<text');
    expect(text(html)).toContain('Sat, Dec 26 Tries only');
  });

  it('holds the month still while it loads, and says nothing it does not know', () => {
    const html = page();
    expect(html).toContain('aria-busy="true"');
    expect(text(html)).toContain('December 2026');
    for (const part of ['Climb once', 'data-control', 'Week of']) expect(html).not.toContain(part);
  });

  it('offers Try again when the streak or the month fails', () => {
    const failed = (key: readonly string[], answer?: StreakAnswer) => {
      const qc = new QueryClient();
      if (answer) qc.setQueryData(STREAK_KEY, answer);
      qc.setQueryDefaults(key, { retryOnMount: false });
      qc.getQueryCache().build(qc, { queryKey: key }).setState({ status: 'error', error: new Error('500'), fetchStatus: 'idle' } as never);
      return renderToStaticMarkup(<QueryClientProvider client={qc}><StreakPage onPause={() => {}} /></QueryClientProvider>);
    };
    expect(text(failed(STREAK_KEY))).toContain("Couldn't load your streak. Try again");
    const month = text(failed(calendarKey('2026-12'), { today: TODAY, days: FIVE, paused: [] }));
    expect(month).toContain("Couldn't load your sends. Try again");
    expect(month).toContain('5 weeks');
  });
});

describe('the streak row', () => {
  const row = (answer?: Partial<StreakAnswer>) => text(render(<StreakRow />, answer)).trim();
  it('shows the weeks, and a pause only while it is on', () => {
    expect(row({ days: FIVE })).toBe('Streak 5 weeks');
    expect(row({ days: FIVE, paused: ['2026-12-28'] })).toBe('Streak 5 weeks, paused');
    expect(row({ days: [...FIVE, TODAY], paused: ['2027-01-04'] })).toBe('Streak 6 weeks');
    expect(row({})).toBe('Streak');
    expect(row()).toBe('Streak');
  });
});

describe('the pause page', () => {
  it('starts this week while nothing is logged in it, else next week', () => {
    const now = text(render(<PausePage onDone={() => {}} />, { days: FIVE }));
    expect(now).toContain('For rest, an injury or a trip. Your 5 weeks are kept, and you can pause again when it ends.');
    expect(now).toContain('This week Back Mon, Jan 4 2 weeks Back Mon, Jan 11 3 weeks Back Mon, Jan 18 4 weeks Back Mon, Jan 25 Pause this week');
    expect(text(render(<PausePage onDone={() => {}} />, { days: [...FIVE, TODAY] }))).toContain('Next week Back Mon, Jan 11');
  });
});
