import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { KEY_LINES, MapKeyRows } from './MapKey';

const texts = (html: string) => [...html.matchAll(/data-key-row[^>]*>(.*?)<\/li>/gs)].map((m) => m[1]!.replace(/<svg.*?<\/svg>/gs, '').replace(/<[^>]+>/g, '').replace(/&#x27;/g, "'").trim());

describe('the map key', () => {
  it('the crew key lists exactly 5 rows and the individual key 6', () => {
    expect(KEY_LINES.crew).toHaveLength(5);
    expect(KEY_LINES.individual).toHaveLength(6);
    expect(texts(renderToStaticMarkup(<MapKeyRows view="crew" />))).toHaveLength(5);
    expect(texts(renderToStaticMarkup(<MapKeyRows view="individual" />))).toHaveLength(6);
  });

  it('says each signal in plain words, as the spec lists them', () => {
    expect(texts(renderToStaticMarkup(<MapKeyRows view="crew" />))).toEqual([
      'Floor ink — the crew holding that section',
      'Badge — who holds the section, or Open',
      'Two inks and swords — another crew is within one send of taking it',
      'Pins — the climbs, in their hold colour',
      "Yellow — what you've selected",
    ]);
    expect(texts(renderToStaticMarkup(<MapKeyRows view="individual" />))).toEqual([
      'Wall ink — who holds the wall',
      'Darker dots — held more strongly; it thins as the holder fades',
      'Two inks and swords — someone is within one send of taking it',
      'Pins — the climbs, in their hold colour',
      "Yellow — what you've selected",
      'Bounty — a wall worth extra XP this week',
    ]);
  });

  it('swatches never use red: a crew is never red', () => {
    for (const view of ['crew', 'individual'] as const) {
      const html = renderToStaticMarkup(<MapKeyRows view={view} />);
      expect(html).not.toMatch(/ink-vermilion|F15060/i);
    }
  });
});
