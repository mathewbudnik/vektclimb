// The kit's row API (integration of the glass swarm, 2026-12-15): SheetRows takes a className, SheetRow takes a leading
// node, a node as its second line and attrs spread onto the row. Rows that use none of these render as before.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { holdLook } from '../map/holdLook';
import { HOUSE_CURVE } from './curves';
import { AvatarChip, GradeChip, SHEET_PAGE_SPRING, SheetRow, SheetRows } from './sheetKit';

const GROUP = 'mx-4 mt-5 overflow-hidden rounded-[14px] bg-white/[0.06] [&amp;&gt;*+*]:border-t [&amp;&gt;*+*]:border-white/[0.08]';

describe('SheetRows', () => {
  it('keeps its own classes when given none', () => {
    expect(renderToStaticMarkup(<SheetRows>x</SheetRows>)).toBe(`<div class="${GROUP}">x</div>`);
  });

  it('adds a className after its own', () => {
    expect(renderToStaticMarkup(<SheetRows className="mt-0! mx-0!">x</SheetRows>)).toBe(`<div class="${GROUP} mt-0! mx-0!">x</div>`);
  });
});

describe('SheetRow leading', () => {
  it('draws the leading node before the title, in a box that does not shrink', () => {
    const html = renderToStaticMarkup(<SheetRow title="Comp Wall" leading={<i data-chip>V4</i>} />);
    expect(html).toContain('<span class="flex shrink-0 items-center"><i data-chip="true">V4</i></span>');
    expect(html.indexOf('data-chip')).toBeLessThan(html.indexOf('Comp Wall'));
  });

  it('draws nothing extra without one, or with a condition that is false', () => {
    const plain = renderToStaticMarkup(<SheetRow title="A" />);
    expect(plain).not.toContain('shrink-0');
    expect(renderToStaticMarkup(<SheetRow title="A" leading={null} />)).toBe(plain);
    const shown = false;
    expect(renderToStaticMarkup(<SheetRow title="A" leading={shown && <i>V4</i>} />)).toBe(plain);
  });
});

describe('SheetRow sub', () => {
  it('takes a node as its second line', () => {
    const html = renderToStaticMarkup(<SheetRow title="Blue V3" sub={<span data-line>Set 3 Dec · 4 tries</span>} />);
    expect(html).toContain('min-h-[60px]');
    expect(html).toContain('<span class="block text-[13px] text-fg-muted"><span data-line="true">Set 3 Dec · 4 tries</span></span>');
  });

  it('still takes a string', () => {
    const html = renderToStaticMarkup(<SheetRow title="Traffic" sub="Where climbers went this week" />);
    expect(html).toContain('<span class="block text-[13px] text-fg-muted">Where climbers went this week</span>');
  });
});

describe('SheetRow title', () => {
  it('shrinks and cuts a long name short, so the check circle stays in the row', () => {
    const html = renderToStaticMarkup(<SheetRow title={'A'.repeat(40)} checked={false} />);
    expect(html).toContain(`<span class="min-w-0 flex-1 truncate text-[16px]">${'A'.repeat(40)}</span>`);
  });
});

describe('SheetRow attrs', () => {
  it('spreads data-* and aria-* onto the row', () => {
    const html = renderToStaticMarkup(<SheetRow title="Warm-ups" data="list-l1" attrs={{ 'data-list-choice': 'l1', 'aria-label': 'Warm-ups, 3 climbs', 'data-sent': true }} />);
    expect(html).toMatch(/^<button type="button" data-row="list-l1" data-list-choice="l1" aria-label="Warm-ups, 3 climbs" data-sent="true" class="vekt-glass-row /);
  });

  it('may replace aria-pressed for a checkbox row', () => {
    const html = renderToStaticMarkup(<SheetRow title="Warm-ups" checked attrs={{ role: 'checkbox', 'aria-checked': true, 'aria-pressed': undefined }} />);
    expect(html).toContain('role="checkbox"');
    expect(html).toContain('aria-checked="true"');
    expect(html).not.toContain('aria-pressed');
  });

  it('never replaces the row’s class', () => {
    const html = renderToStaticMarkup(<SheetRow title="A" attrs={{ className: 'plain' }} />);
    expect(html).toContain('class="vekt-glass-row ');
    expect(html).not.toContain('class="plain"');
  });
});

// The shared pieces (wave 2, 2026-12-15): one avatar, one grade chip, one page spring.
describe('AvatarChip', () => {
  it('is R7’s You sheet avatar at lg: 44 px, the first letter at 17 px, 600', () => {
    const html = renderToStaticMarkup(<AvatarChip name=" mathew budnik" size="lg" />);
    expect(html).toBe('<span aria-hidden="true" data-avatar="lg" class="grid shrink-0 place-items-center overflow-hidden rounded-full bg-white/[0.08] font-semibold text-fg size-11 text-[17px]">M</span>');
  });

  it('has a size for posts and one for comments', () => {
    expect(renderToStaticMarkup(<AvatarChip name="Ana" size="md" />)).toContain('size-9 text-[14px]');
    expect(renderToStaticMarkup(<AvatarChip name="Ana" size="sm" />)).toContain('size-8 text-[12px]');
  });

  it('draws the person icon for nobody and an empty chip while the name loads', () => {
    expect(renderToStaticMarkup(<AvatarChip name={null} size="lg" />)).toMatch(/<svg[^>]*class="size-5 text-\[#C9C8CE\]"/);
    expect(renderToStaticMarkup(<AvatarChip name="" size="lg" />)).toMatch(/text-\[17px\]"><\/span>$/);
  });

  it('fills the circle with a photo', () => {
    const html = renderToStaticMarkup(<AvatarChip name="Ana" photoUrl="/halftone/hand-reach-dark.jpg" size="md" />);
    expect(html).toContain('<img src="/halftone/hand-reach-dark.jpg" alt="" class="size-full object-cover"/>');
    expect(html).not.toContain('>A<');
  });
});

describe('GradeChip', () => {
  const teal = holdLook('#33b5a5', true);

  it('is the climb sheet header chip at lg, in the hold’s vivid colour', () => {
    const html = renderToStaticMarkup(<GradeChip grade="V4" colour="#33b5a5" size="lg" />);
    expect(html).toContain('data-grade-chip="V4" class="inline-grid shrink-0 place-items-center font-semibold tabular-nums h-[26px] min-w-[38px] rounded-[9px] px-1.5 text-[14px]"');
    expect(html).toContain(`background:${teal.background};color:${teal.color}`);
    expect(html).not.toContain('box-shadow');
    expect(html).not.toContain('sr-only');
  });

  it('takes a hex without its #, and gives a black hold a hairline edge', () => {
    expect(renderToStaticMarkup(<GradeChip grade="V4" colour="33b5a5" size="lg" />)).toContain(`background:${teal.background}`);
    const black = holdLook('#111111', true);
    expect(black.family).toBe('black');
    expect(renderToStaticMarkup(<GradeChip grade="V9" colour="#111111" size="lg" />)).toContain(`box-shadow:inset 0 0 0 1px ${black.edge}`);
  });

  it('is a quiet chip with no colour, or a colour that is not a hex', () => {
    for (const colour of [null, undefined, '', 'Purple'])
      expect(renderToStaticMarkup(<GradeChip grade="V2" colour={colour} size="sm" />)).toContain('style="background:rgb(255 255 255 / 0.12);color:#E4E3E8"');
  });

  it('has a row size and a strip size', () => {
    expect(renderToStaticMarkup(<GradeChip grade="V2" colour={null} size="md" />)).toContain('h-[24px] min-w-[36px] rounded-[8px] px-1.5 text-[13px]');
    expect(renderToStaticMarkup(<GradeChip grade="V2" colour={null} size="sm" />)).toContain('h-[22px] min-w-[32px] rounded-[7px] px-1 text-[12px]');
  });

  it('says the colour when named, and takes placement classes after its own', () => {
    const html = renderToStaticMarkup(<GradeChip grade="V4" colour="#33b5a5" size="sm" named className="mr-2 align-middle" />);
    expect(html).toContain('text-[12px] mr-2 align-middle"');
    expect(html).toContain(`V4<span class="sr-only">, ${teal.family}</span>`);
    expect(renderToStaticMarkup(<GradeChip grade="V4" colour={null} size="sm" named />)).not.toContain('sr-only');
  });
});

describe('SHEET_PAGE_SPRING', () => {
  it('is the house curve, which the compositor plays', () => {
    expect(SHEET_PAGE_SPRING).toBe(HOUSE_CURVE);
  });
});
