import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DateSheet, ZoneTabs } from './AssignmentScreen';
import { boardDay, dayTitle, emptyLine, offersPlanDay, offersPlanEmptyDay, opensBoard, pastSetDays, setParam, shownSetName, shownTab, upcomingSetDays, zoneTabs, type ZoneTab } from './assignment';

const TODAY = '2026-12-08';
const row = (wall: string, status: ZoneTab['set']['status'], id = `${wall}-${status}`) => ({ wall: { id: wall, name: `Hummingbird ${wall}` }, set: { id, status } }) as ZoneTab;
const noop = () => undefined;

describe('the date list', () => {
  it('holds set days before today, newest first, once each', () => {
    expect(pastSetDays(['2026-11-24', '2026-12-12', '2026-12-03', TODAY, '2026-12-03'], TODAY)).toEqual(['2026-12-03', '2026-11-24']);
  });

  it('reads a day as Today, a weekday and date, or with the year when it is another year', () => {
    expect(dayTitle(TODAY, TODAY)).toBe('Today');
    expect(dayTitle('2026-12-03', TODAY)).toBe('Thu 3 Dec');
    expect(dayTitle('2025-12-03', TODAY)).toBe('Wed 3 Dec 2025');
  });

  it('shows Today, then five days, then Load more', () => {
    const days = ['2026-12-03', '2026-11-24', '2026-11-19', '2026-11-13', '2026-11-12', '2026-11-05'];
    const html = renderToStaticMarkup(<DateSheet days={days} today={TODAY} date="2026-12-03" onPick={noop} onClose={noop} />);
    expect(html.indexOf('Today')).toBeLessThan(html.indexOf('Thu 3 Dec'));
    expect(html).toContain('Thu 12 Nov');
    expect(html).not.toContain('Thu 5 Nov');
    expect(html).toContain('Load more');
    // The kit's pick row: the day shown carries aria-current and the check, its name in the row's title.
    expect(html).toMatch(/aria-current="true"[^>]*><span[^>]*>Thu 3 Dec<\/span>/);
  });

  it('has no Load more when every day fits', () => {
    expect(renderToStaticMarkup(<DateSheet days={['2026-12-03']} today={TODAY} date={TODAY} onPick={noop} onClose={noop} />)).not.toContain('Load more');
  });
});

describe('which page a day opens on', () => {
  it('today and the days to come open on the map board, where every zone of the day shows together', () => {
    expect(opensBoard(TODAY, TODAY, true)).toBe(true);
    expect(opensBoard('2026-12-12', TODAY, true)).toBe(true);
  });

  it('a past day stays on the zone page: the board reads only planned and live sets', () => {
    expect(opensBoard('2026-12-03', TODAY, true)).toBe(false);
  });

  it('a gym whose climbs still come from Plastic keeps the zone page (it has no board)', () => {
    expect(opensBoard(TODAY, TODAY, false)).toBe(false);
  });

  it('offers Plan a day at a boulder gym only for a day that already has a plan, and always at a gym with ropes', () => {
    const planned = [{ wall: { id: 'w1', name: 'Zone 13' }, set: { status: 'pending' } }] as unknown as ZoneTab[];
    const live = [{ wall: { id: 'w1', name: 'Zone 13' }, set: { status: 'current' } }] as unknown as ZoneTab[];
    expect(offersPlanDay('sst', true, TODAY, TODAY, undefined)).toBe(false);
    expect(offersPlanEmptyDay('sst', true)).toBe(false);
    expect(offersPlanEmptyDay('katy', true)).toBe(true);
    expect(offersPlanEmptyDay('katy', false)).toBe(false);
    expect(offersPlanDay('sst', true, TODAY, TODAY, live)).toBe(false);
    expect(offersPlanDay('sst', true, TODAY, TODAY, planned)).toBe(true);
    expect(offersPlanDay('sst', true, '2026-12-12', TODAY, planned)).toBe(true);
    expect(offersPlanDay('sst', true, '2026-12-03', TODAY, planned)).toBe(false); // it would open today's planner
    expect(offersPlanDay('katy', true, '2026-12-03', TODAY, undefined)).toBe(true);
    expect(offersPlanDay('katy', false, TODAY, TODAY, planned)).toBe(false);
  });

  it('lists the planned days to come, soonest first, once each', () => {
    expect(upcomingSetDays(['2026-12-20', '2026-12-03', TODAY, '2026-12-12', '2026-12-20'], TODAY)).toEqual(['2026-12-12', '2026-12-20']);
  });

  it('puts the days to come above Today in the date list, and Plan a day at its foot', () => {
    const html = renderToStaticMarkup(<DateSheet days={['2026-12-03']} upcoming={['2026-12-12']} today={TODAY} date={TODAY} onPick={noop} onPlan={noop} onClose={noop} />);
    expect(html.indexOf('Sat 12 Dec')).toBeLessThan(html.indexOf('Today'));
    expect(html.indexOf('Today')).toBeLessThan(html.indexOf('Thu 3 Dec'));
    expect(html.indexOf('Thu 3 Dec')).toBeLessThan(html.indexOf('Plan a day'));
  });
});

describe('a plan’s name', () => {
  it('shows the day the plan is for, not the day it was made, when the name ends in a date', () => {
    expect(shownSetName('Hummingbird 7 2026-12-15', '2026-12-16')).toBe('Hummingbird 7 2026-12-16');
  });

  it('is left alone when it already matches or a setter named it', () => {
    expect(shownSetName('Hummingbird 7 2026-12-16', '2026-12-16')).toBe('Hummingbird 7 2026-12-16');
    expect(shownSetName('Winter comp set', '2026-12-16')).toBe('Winter comp set');
  });
});

describe('zone tabs', () => {
  it('one tab per wall in the order given; a wall with two sets that day shows the planned one', () => {
    const tabs = zoneTabs([row('15', 'current'), row('16', 'past'), row('15', 'pending')]);
    expect(tabs.map((t) => t.set.id)).toEqual(['15-pending', '16-past']);
  });

  it('opens the wall in ?zone=, else the first', () => {
    const tabs = zoneTabs([row('15', 'past'), row('16', 'past')]);
    expect(shownTab(tabs, '16')?.wall.id).toBe('16');
    expect(shownTab(tabs, 'gone')?.wall.id).toBe('15');
    expect(shownTab([], undefined)).toBeNull();
  });

  it('gives the zone page no set id for the set up now, so it stays editable', () => {
    expect(setParam(row('15', 'current').set)).toBeUndefined();
    expect(setParam(row('15', 'past').set)).toBe('15-past');
    expect(setParam(row('15', 'pending').set)).toBe('15-pending');
  });

  it('renders VEKT wall names as tabs, with the open one selected', () => {
    const html = renderToStaticMarkup(<ZoneTabs tabs={[row('15', 'past'), row('16', 'past')]} shown="16" nameOf={(n) => n} onPick={noop} />);
    expect(html).toMatch(/aria-selected="false"[^>]*>Hummingbird 15/);
    expect(html).toMatch(/aria-selected="true"[^>]*>Hummingbird 16/);
  });
});

describe('wording', () => {
  it('an empty day is stated plainly', () => {
    expect(emptyLine(TODAY, TODAY)).toBe('No sets today.');
    expect(emptyLine('2026-12-03', TODAY)).toBe('No sets on Thu 3 Dec.');
  });

  it('the planning board opens on the shown day when it is still to come, else today', () => {
    expect(boardDay('2026-12-03', TODAY)).toBe(TODAY);
    expect(boardDay('2026-12-12', TODAY)).toBe('2026-12-12');
  });

  it('never says due, overdue or days left', () => {
    const html = [
      renderToStaticMarkup(<DateSheet days={['2026-12-03', '2026-10-01']} today={TODAY} date={TODAY} onPick={noop} onClose={noop} />),
      renderToStaticMarkup(<DateSheet days={[]} today={TODAY} date={TODAY} onPick={noop} onClose={noop} />),
      emptyLine(TODAY, TODAY),
      emptyLine('2026-10-01', TODAY),
    ].join(' ');
    expect(html).not.toMatch(/\bdue\b|overdue|days? left/i);
  });
});
