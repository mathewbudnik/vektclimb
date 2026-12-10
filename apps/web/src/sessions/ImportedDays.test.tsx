import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ImportedDays } from './SessionsSection';

const days = [
  { day: '2024-03-15', sends: 2, flashes: 1, hardest: 'V5', climbs: [{ id: 'a', grade: 'V4', flash: true, stars: 4, note: '<b>=1+1</b>' }, { id: 'b', grade: 'V5', flash: false, stars: null, note: null }] },
];

describe('ImportedDays', () => {
  it('renders nothing without days', () => {
    expect(renderToStaticMarkup(<ImportedDays days={[]} moreDays={0} />)).toBe('');
  });
  it('shows the heading, the day, its line and its climbs, with no links', () => {
    const html = renderToStaticMarkup(<ImportedDays days={days} moreDays={0} />);
    expect(html).toContain('Logged before VEKT');
    expect(html).toContain('data-imported-day="2024-03-15"');
    expect(html).toContain('Fri 15 Mar');
    expect(html).toContain('2 climbs, 1 flash, hardest V5');
    expect(html).toContain('V4 · Flash · ★4 · &lt;b&gt;=1+1&lt;/b&gt;');
    expect(html).not.toContain('<a ');
    expect(html).not.toContain('XP');
    expect(html).not.toContain('earlier');
  });
  it('says how many earlier days are not shown', () => {
    expect(renderToStaticMarkup(<ImportedDays days={days} moreDays={3} />)).toContain('And 3 earlier days.');
    expect(renderToStaticMarkup(<ImportedDays days={days} moreDays={1} />)).toContain('And 1 earlier day.');
  });
});
