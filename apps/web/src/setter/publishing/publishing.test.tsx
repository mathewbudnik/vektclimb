// Round 4, track P: the publish-day button, the fix-list line and the fix list's rows.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory, createRootRoute, createRouter } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { DayReady, ReadyRow, SetterDay, SetterGym } from '@vekt/shared';
import { KEYS } from '../api';
import { NotReadyError, READY_KEY, fixLine, notReadyLine, readyCounts, rowTarget } from '../apiPublish';
import { FixListLink } from './FixListLink';
import { FixWall } from './FixListScreen';
import { PublishDayButton } from './PublishDayButton';

const DATE = '2026-12-08';
const row = (over: Partial<ReadyRow> = {}): ReadyRow => ({
  climbId: 'c1', problems: ['not_complete'], color: { name: 'Orange', hex: '#fd9827', hex2: null, retired: false }, grade: 'V5', holder: 'jo', holderName: 'Jo', canPublish: false, ...over,
});
const wall = (over: Partial<DayReady['walls'][number]> = {}): DayReady['walls'][number] => ({ wallId: 'w1', wallName: 'Geo 20', setId: 's1', status: 'pending', ready: 3, problems: [], ...over });
const ready = (...walls: DayReady['walls']): DayReady => ({ date: DATE, walls });
const day = (status: 'pending' | 'current' = 'pending') => ({ date: DATE, rev: 'r1', walls: [{ id: 'w1', set: { id: 's1', status, climbs: [] } }] }) as unknown as SetterDay;

/** The element's markup inside a router and a query cache holding the gym (with `role`) and the day's readiness. */
async function render(el: ReactNode, data: DayReady | undefined, role: 'admin' | 'setter' = 'admin'): Promise<string> {
  const qc = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  if (data) qc.setQueryData(READY_KEY('sst', DATE), data);
  qc.setQueryData(KEYS.gym('sst'), { slug: 'sst', name: 'SST', role, staff: [], colors: [], walls: [] } as unknown as SetterGym);
  const root = createRootRoute({ component: () => <QueryClientProvider client={qc}>{el}</QueryClientProvider> });
  const router = createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: ['/'] }) });
  await router.load();
  return renderToStaticMarkup(<RouterProvider router={router} />);
}

describe('readyCounts', () => {
  it('counts what one press would put live, what is not ready, and what was left unpublished', () => {
    const c = readyCounts(
      ready(
        wall({ ready: 3, problems: [row(), row({ climbId: 'c2', problems: [], color: { name: 'Mint', hex: '#aaf0d1', hex2: null, retired: true } })] }),
        wall({ wallId: 'w2', wallName: 'Geo 21', ready: 0, problems: [row({ climbId: 'c3' })] }),
        wall({ wallId: 'w3', wallName: 'Cave', status: 'current', ready: 6, problems: [row({ climbId: 'c4', problems: [], canPublish: true }), row({ climbId: 'c5' })] }),
      ),
    );
    expect(c).toEqual({ walls: ['Geo 20'], climbs: 3, staying: ['Geo 21'], notReady: 2, unpublished: 2 });
  });
});

describe('fixLine', () => {
  it('says what is not published once the day is up, else what is not ready, else nothing', () => {
    expect(fixLine({ walls: [], climbs: 0, staying: [], notReady: 0, unpublished: 1 })).toEqual({ text: '1 climb not published', urgent: true });
    expect(fixLine({ walls: ['Geo 20'], climbs: 3, staying: [], notReady: 2, unpublished: 0 })).toEqual({ text: '2 climbs not ready', urgent: false });
    expect(fixLine({ walls: ['Geo 20'], climbs: 3, staying: [], notReady: 0, unpublished: 0 })).toBeNull();
  });
});

describe('notReadyLine', () => {
  it('names the climb and what it is missing', () => {
    expect(notReadyLine(new NotReadyError([{ climbId: 'c', text: 'purple V?', problems: ['no_grade'] }]))).toBe('Not published: purple V? has no grade.');
    expect(notReadyLine(new NotReadyError([{ climbId: 'a', text: 'orange V5', problems: ['not_complete'] }, { climbId: 'b', text: 'red V2', problems: ['no_colour', 'no_spot'] }]))).toBe(
      'Not published: orange V5 is not Complete; red V2 has no colour, no spot.',
    );
    expect(notReadyLine(new Error('x'))).toBeNull();
  });
});

describe('rowTarget', () => {
  it('a climb missing its grade or colour opens where that can be set; anything else opens the finish sheet', () => {
    expect(rowTarget(row(), 'pending')).toBe('sheet');
    expect(rowTarget(row({ problems: ['not_complete', 'no_spot'] }), 'current')).toBe('sheet');
    expect(rowTarget(row({ problems: ['no_grade'] }), 'pending')).toBe('plan');
    expect(rowTarget(row({ problems: ['not_complete', 'no_colour'] }), 'current')).toBe('editor');
  });
});

describe('PublishDayButton', () => {
  it('offers a head setter one button for the day, beside what is not ready', async () => {
    const html = await render(<PublishDayButton slug="sst" date={DATE} day={day()} />, ready(wall({ problems: [row()] })));
    expect(html).toContain('Publish day');
    expect(html).toContain('1 climb not ready');
    expect(html).toContain(`href="/setter/sst/fix/${DATE}"`);
  });
  it('a setter sees what is not ready but no publish button', async () => {
    const html = await render(<PublishDayButton slug="sst" date={DATE} day={day()} />, ready(wall({ problems: [row()] })), 'setter');
    expect(html).not.toContain('Publish day');
    expect(html).toContain('1 climb not ready');
  });
  it('once the day is up it says what was left off the map', async () => {
    const html = await render(<PublishDayButton slug="sst" date={DATE} day={day('current')} />, ready(wall({ status: 'current', problems: [row()] })));
    expect(html).not.toContain('Publish day');
    expect(html).toContain('1 climb not published');
  });
  it('renders nothing before the read lands, or when the day is up with nothing left', async () => {
    expect(await render(<PublishDayButton slug="sst" date={DATE} day={day()} />, undefined)).toBe('');
    expect(await render(<PublishDayButton slug="sst" date={DATE} day={day('current')} />, ready(wall({ status: 'current' })))).toBe('');
  });
});

describe('FixListLink', () => {
  it('links to the fix list with the count', async () => {
    const html = await render(<FixListLink slug="sst" date={DATE} />, ready(wall({ status: 'current', problems: [row()] })));
    expect(html).toContain(`href="/setter/sst/fix/${DATE}"`);
    expect(html).toContain('1 climb not published');
  });
  it('renders nothing when every climb is ready or live', async () => {
    expect(await render(<FixListLink slug="sst" date={DATE} />, ready(wall()))).toBe('');
    expect(await render(<FixListLink slug="sst" date={DATE} />, undefined)).toBe('');
  });
});

describe('FixWall', () => {
  const noop = () => undefined;
  it('lists each climb with its holder and why, and offers Publish this climb on a fixed one', async () => {
    const w = wall({ status: 'current', ready: 6, problems: [row({ problems: ['not_complete', 'no_grade'], grade: 'V?' }), row({ climbId: 'c2', problems: [], canPublish: true, holderName: 'Ben', holder: 'ben' })] });
    const html = await render(<FixWall wall={w} me="ben" admin={false} busy={null} onOpen={noop} onPublish={noop} />, undefined);
    expect(html).toContain('Geo 20');
    expect(html).toContain('not Complete, no grade');
    expect(html).toContain('Jo');
    expect(html.match(/Publish this climb/g)).toHaveLength(1);
  });
  it('only its holder or a head setter gets the publish button', async () => {
    const w = wall({ status: 'current', problems: [row({ problems: [], canPublish: true })] });
    expect(await render(<FixWall wall={w} me="ben" admin={false} busy={null} onOpen={noop} onPublish={noop} />, undefined)).not.toContain('Publish this climb');
    expect(await render(<FixWall wall={w} me="ben" admin busy={null} onOpen={noop} onPublish={noop} />, undefined)).toContain('Publish this climb');
  });
  it('names a colour retired since it was taken', async () => {
    const w = wall({ problems: [row({ problems: [], color: { name: 'Mint', hex: '#aaf0d1', hex2: null, retired: true } })] });
    expect(await render(<FixWall wall={w} me="jo" admin={false} busy={null} onOpen={noop} onPublish={noop} />, undefined)).toContain('colour retired');
  });
});
