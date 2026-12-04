import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { KEY_LINES, MapKeyPanel, MapKeyRows } from './MapKey';

const texts = (html: string) => [...html.matchAll(/data-key-row[^>]*>(.*?)<\/li>/gs)].map((m) => m[1]!.replace(/<svg.*?<\/svg>/gs, '').replace(/<[^>]+>/g, '').replace(/&#x27;/g, "'").trim());

describe('the map key', () => {
  it('the crew key lists exactly 4 rows and the individual key 6', () => {
    expect(KEY_LINES.crew).toHaveLength(4);
    expect(KEY_LINES.individual).toHaveLength(6);
    expect(texts(renderToStaticMarkup(<MapKeyRows view="crew" />))).toHaveLength(4);
    expect(texts(renderToStaticMarkup(<MapKeyRows view="individual" />))).toHaveLength(6);
  });

  it('says each signal in plain words, as the spec lists them', () => {
    expect(texts(renderToStaticMarkup(<MapKeyRows view="crew" />))).toEqual([
      'Floor ink — the crew holding that wall',
      'Badge — who holds the wall, or Open',
      'Two inks and swords — another crew is close, and sent here in the last two days',
      "Yellow — what you've selected",
    ]);
    expect(texts(renderToStaticMarkup(<MapKeyRows view="individual" />))).toEqual([
      'Wall ink — who holds that piece of wall',
      'Darker dots — the holder has more of the points on that piece',
      'Two inks and swords — someone is within one send of taking it',
      "Yellow — what you've selected",
      "Trophy bounty — hold the wall at Wednesday's close for extra XP",
      'Lightning bounty — send the marked climb for extra XP',
    ]);
  });

  it('no longer explains Pins, which the map does not draw any more', () => {
    for (const view of ['crew', 'individual'] as const) {
      expect(texts(renderToStaticMarkup(<MapKeyRows view={view} />)).some((t) => t.startsWith('Pins'))).toBe(false);
    }
  });

  it('the popover shows the extra slot above the rows, when given one', () => {
    const html = renderToStaticMarkup(<MapKeyPanel view="individual" extra={<p>Ink list</p>} />);
    expect(html).toContain('Ink list');
    expect(html.indexOf('Ink list')).toBeLessThan(html.indexOf('data-key-row'));
  });

  it('swatches never use red: a crew is never red', () => {
    for (const view of ['crew', 'individual'] as const) {
      const html = renderToStaticMarkup(<MapKeyRows view={view} />);
      expect(html).not.toMatch(/ink-vermilion|F15060/i);
    }
  });
});
