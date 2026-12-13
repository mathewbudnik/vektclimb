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
});
