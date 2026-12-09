// Wall settings' Change live set: the choices, the confirm words, and who sees the button.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AdminWall, LiveSetChoices } from '@vekt/shared';
import { ADMIN_KEYS } from '../apiAdmin';
import { ChangeLiveSetSheet, canChangeLiveSet, changeWords } from './ChangeLiveSetSheet';

const DEC_1 = Date.UTC(2026, 11, 1, 18);
const NOV_3 = Date.UTC(2026, 10, 3, 18);
const reset = { id: 'b', name: 'Hummingbird 13 Dec 1', setDate: DEC_1, climbs: 12 };
const older = { id: 'a', name: 'Hummingbird 13 Nov 3', setDate: NOV_3, climbs: 11 };
const bare = { id: 'z', name: 'Hummingbird 13 Oct 6', setDate: NOV_3, climbs: 0 };

const wall = (over: Partial<AdminWall> = {}) => ({ id: 'w', name: 'Zone 13', shown: 'Hummingbird 13', retiredAt: null, everSet: true, ...over }) as AdminWall;

describe('change live set words', () => {
  it('names the set going up, the set coming down, and both counts', () => {
    const w = changeWords(older, reset, 'Hummingbird 13');
    expect(w.title).toBe('Put “Hummingbird 13 Nov 3” back up');
    expect(w.lines[0]).toBe('Goes live: Hummingbird 13 Nov 3, 11 climbs.');
    expect(w.lines[1]).toBe('Comes down: Hummingbird 13 Dec 1, 12 climbs. It’s banked like any reset.');
    expect(w.lines.join(' ')).toContain('Climbers keep every climb they logged on both sets.');
  });

  it('says so when nothing is up', () => {
    expect(changeWords(older, null, 'Hummingbird 13').lines[1]).toBe('Nothing is up on Hummingbird 13 now, so nothing comes down.');
  });

  it('never says due', () => {
    expect(JSON.stringify(changeWords(older, reset, 'Hummingbird 13')).toLowerCase()).not.toMatch(/\bdue\b|overdue/);
  });
});

describe('who can change it', () => {
  it('a wall run in VEKT that has been set and is not retired', () => {
    expect(canChangeLiveSet(wall(), true)).toBe(true);
    expect(canChangeLiveSet(wall(), false)).toBe(false);
    expect(canChangeLiveSet(wall({ everSet: false }), true)).toBe(false);
    expect(canChangeLiveSet(wall({ retiredAt: 1 }), true)).toBe(false);
  });
});

describe('the sheet', () => {
  const render = (choices: LiveSetChoices) => {
    const qc = new QueryClient();
    qc.setQueryData(ADMIN_KEYS.liveSet('w'), choices);
    return renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <ChangeLiveSetSheet wall={wall()} onDone={() => undefined} onClose={() => undefined} />
      </QueryClientProvider>,
    );
  };

  it('shows what is up and lists the older sets to pick from', () => {
    const html = render({ current: reset, past: [older, bare] });
    expect(html).toContain('Up now');
    expect(html).toContain('Hummingbird 13 Dec 1');
    expect(html).toContain('Hummingbird 13 Nov 3');
    expect(html).toContain('11 climbs');
    expect(html).toContain('Nothing left to put up');
  });

  it('says when there is no older set', () => {
    expect(render({ current: reset, past: [] })).toContain('no older set to put back up');
  });
});
