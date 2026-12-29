import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PetalMenu, type PetalMenuState } from './PetalMenu';
import { petalLayout } from './petalLayout';

const menu = (over: Partial<PetalMenuState> = {}, preferred: 1 | -1 = 1): PetalMenuState => ({
  origin: [200, 400],
  layout: petalLayout([200, 400], [390, 800], preferred),
  grade: 'V4',
  hold: '#E02424',
  enabled: [true, true, true],
  ...over,
});
const render = (m: PetalMenuState | null, hover: number | null = null) => renderToStaticMarkup(<PetalMenu menu={m} hover={hover} />);
const petalTags = (html: string) => html.match(/<div[^>]*data-petal="[^"]*"[^>]*>/g) ?? [];

describe('PetalMenu', () => {
  it('renders nothing pickable without a menu', () => {
    const html = render(null);
    expect(html).not.toContain('data-petal=');
    expect(html).not.toContain('data-petal-menu');
    expect(html).toContain('aria-hidden="true"');
  });

  it('renders flash, send and try in order with their names', () => {
    const html = render(menu());
    expect([...html.matchAll(/data-petal="(\w+)"/g)].map((m) => m[1])).toEqual(['flash', 'send', 'try']);
    expect([...html.matchAll(/data-petal-label[^>]*>(\w+)</g)].map((m) => m[1])).toEqual(['Flash', 'Send', 'Try']);
    expect(html).toContain('data-petal-veil');
  });

  it('follows the layout side', () => {
    expect(render(menu())).toContain('data-side="east"');
    expect(render(menu({ layout: petalLayout([200, 400], [390, 800], -1) }))).toContain('data-side="west"');
  });

  it('marks only the picked petal and shows the release line once', () => {
    const html = render(menu(), 1);
    const tags = petalTags(html);
    expect(tags.filter((t) => t.includes('data-petal-hover'))).toHaveLength(1);
    expect(tags.find((t) => t.includes('data-petal="send"'))).toContain('data-petal-hover');
    expect(html.match(/Release to log/g)).toHaveLength(1);
    expect(render(menu(), null)).not.toContain('Release to log');
  });

  it('at a gym playing Territory each choice says what it adds, and the release line goes', () => {
    const html = render(menu({ clear: true, accent: '#FF4FA3', does: ['+130', '+100', null] }), 1);
    expect([...html.matchAll(/data-petal-does[^>]*>([^<]+)</g)].map((m) => m[1])).toEqual(['+130', '+100']);
    expect(html).not.toContain('Release to log');
  });

  it('marks a disabled petal', () => {
    const tags = petalTags(render(menu({ enabled: [false, true, true] })));
    expect(tags.find((t) => t.includes('data-petal="flash"'))).toContain('data-petal-disabled');
    expect(tags.find((t) => t.includes('data-petal="send"'))).not.toContain('data-petal-disabled');
  });

  it('never reads a disabled petal as picked', () => {
    const html = render(menu({ enabled: [false, true, true] }), 0);
    expect(petalTags(html).find((t) => t.includes('data-petal="flash"'))).not.toContain('data-petal-hover');
    expect(html).not.toContain('Release to log');
  });

  it('shows the grade in the core', () => {
    const html = render(menu());
    expect(html).toContain('data-petal-core');
    expect(html).toMatch(/data-grade-squircle[^>]*>V4</);
  });

  it('keeps the prototype glass with no zone colour (the map-first switch off)', () => {
    const html = render(menu(), 1);
    expect(html).not.toContain('data-petal-glass');
    expect(html).not.toContain('--gk-');
    expect(html).toContain('color-mix(in srgb, #E02424 26%, transparent)');
  });

  it('with a zone colour, uses the glass kit and puts the colour on the picked petal and the ring only', () => {
    const html = render(menu({ accent: '#79C1B4' }), 1);
    expect(html.match(/data-petal-glass="kit"/g)).toHaveLength(3);
    expect(html.match(/linear-gradient\(#79C1B4, #79C1B4\)/g)).toHaveLength(1);
    expect(html.match(/linear-gradient\(var\(--gk-fill\), var\(--gk-fill\)\)/g)).toHaveLength(2);
    expect(html).toContain('color-mix(in srgb, #79C1B4 40%, transparent)');
  });
});
