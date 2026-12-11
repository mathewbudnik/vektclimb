import type { Progress } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PyramidTabs } from './ProgressSection';

const pyr = (sends: number) => ({ sends, flashes: 1, hardest: sends ? 4 : null, rows: sends ? [{ grade: 4, sends, flashes: 1 }] : [] });
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('PyramidTabs', () => {
  it('opens on 3 months with the range tabs and the pyramid', () => {
    const pyramid: Progress['pyramid'] = { d30: pyr(0), d90: pyr(5), all: pyr(9) };
    const html = renderToStaticMarkup(<PyramidTabs pyramid={pyramid} />);
    expect(html).toMatch(/aria-selected="true"[^>]*>3 months</);
    for (const l of ['30 days', '3 months', 'All time']) expect(text(html)).toContain(l);
    expect(html).toContain('data-pyramid');
    expect(text(html)).toContain('Climbs sent 5');
  });

  it('an empty range says so', () => {
    const html = renderToStaticMarkup(<PyramidTabs pyramid={{ d30: pyr(0), d90: pyr(0), all: pyr(3) }} />);
    expect(text(html)).toContain('No sends in the last 3 months.');
    expect(html).not.toContain('data-pyramid');
  });
});
