import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { SetterClimb, SetterColor } from '@vekt/shared';
import { markPaint } from '../Swatch';
import { GradePanel } from './GradePanel';
import type { Spot } from './mapSpots';

const colour = (id: string, name: string, hex: string, family: SetterColor['family']): SetterColor => ({ id, name, hex, hex2: null, gradeStart: null, gradeEnd: null, sort: 0, family });
const COLORS = [colour('r', 'Red', '#E5484D', 'warm'), colour('b', 'Blue', '#3E8BF0', 'cool'), colour('k', 'Black', '#1B1B1F', 'neutral')];
const climb = (over: Partial<SetterClimb> = {}): SetterClimb => ({
  id: 'c1', setId: 's', wallId: 'a', colorId: 'b', grade: 4, status: 1, setterIds: [], tags: [], risk: 0, intensity: 0, complexity: 0, notes: null, name: null,
  gem: false, benchmark: false, points: null, pin: null, dateSet: null, live: false, stripped: false, version: 1, claimedBy: 'me', stretch: 0, pos: 1, ...over,
});
const spot: Spot = { wallId: 'a', stretch: 0, pos: 1, climb: null, holder: 'me', at: [0, 0] };
const noop = () => undefined;
type Props = Parameters<typeof GradePanel>[0];
const props = (over: Partial<Props> = {}): Props => ({
  spot, climb: null, draftGrade: null, left: {}, over: {}, colors: COLORS, holderInitials: null, busy: false, onGrade: noop, onColour: noop, onFinished: noop, ...over,
});
const html = (over: Partial<Props> = {}) => renderToStaticMarkup(<GradePanel {...props(over)} />);
/** The markup of the grade button for `g`, up to its closing tag. */
const gradeButton = (out: string, g: number) => out.match(new RegExp(`<button[^>]*data-g="${g}"[^>]*>.*?</button>`))?.[0] ?? '';

type El = ReactElement<{ onClick?: () => void; children?: ReactNode; 'data-colour'?: string }>;
const buttons = (node: ReactNode): El[] => {
  if (Array.isArray(node)) return node.flatMap(buttons);
  if (!isValidElement(node)) return [];
  const el = node as El;
  return [...(el.type === 'button' ? [el] : []), ...buttons(el.props.children)];
};

describe('GradePanel', () => {
  it('has V0 to V8 as large buttons and V9 to V13 as small ones', () => {
    const out = html();
    for (let g = 0; g <= 8; g++) expect(gradeButton(out, g)).toContain('data-size="big"');
    for (let g = 9; g <= 13; g++) expect(gradeButton(out, g)).toContain('data-size="small"');
    expect(out).not.toContain('data-g="14"');
  });

  it('shows one dot per boulder still needed under a common grade, at most three, and one amber dot when over plan', () => {
    const out = html({ left: { 2: 1, 3: 5 }, over: { 6: 2 } });
    expect(gradeButton(out, 2).match(/data-dot="need"/g)).toHaveLength(1);
    expect(gradeButton(out, 3).match(/data-dot="need"/g)).toHaveLength(3);
    expect(gradeButton(out, 6).match(/data-dot="over"/g)).toHaveLength(1);
    expect(gradeButton(out, 6)).not.toContain('data-dot="need"');
    expect(gradeButton(out, 5)).not.toContain('data-dot');
  });

  it('fills the picked grade with the boulder’s colour, and white before it has one', () => {
    const coloured = gradeButton(html({ climb: climb({ grade: 4, colorId: 'b' }) }), 4);
    expect(coloured).toContain('aria-pressed="true"');
    expect(coloured).toContain(`background:${markPaint('#3E8BF0')}`);
    const drafted = gradeButton(html({ draftGrade: 7 }), 7);
    expect(drafted).toContain('aria-pressed="true"');
    expect(drafted).toContain('background:#F2F2F3');
    expect(gradeButton(html({ draftGrade: 7 }), 4)).toContain('aria-pressed="false"');
  });

  it('keeps Finished aria-disabled until the boulder has a grade and a colour', () => {
    const finished = (over: Partial<Props>) => html(over).match(/<button[^>]*data-finished[^>]*>/)?.[0] ?? '';
    expect(finished({})).toContain('aria-disabled="true"');
    expect(finished({ draftGrade: 5 })).toContain('aria-disabled="true"');
    expect(finished({ climb: climb({ colorId: 'r', grade: null }) })).toContain('aria-disabled="true"');
    expect(finished({ climb: climb() })).toContain('aria-disabled="false"');
    expect(finished({ climb: climb({ status: 5 }) })).toContain('aria-pressed="true"');
  });

  it('calls onColour with the colour tapped', () => {
    const onColour = vi.fn();
    const swatches = buttons(GradePanel(props({ onColour }))).filter((b) => b.props['data-colour']);
    expect(swatches.map((b) => b.props['data-colour'])).toEqual(['Red', 'Blue', 'Black']);
    swatches[1]!.props.onClick!();
    expect(onColour).toHaveBeenCalledWith(COLORS[1]);
  });

  it('calls onGrade with the grade tapped', () => {
    const onGrade = vi.fn();
    const v11 = buttons(GradePanel(props({ onGrade }))).find((b) => (b.props as { 'data-g'?: number })['data-g'] === 11)!;
    v11.props.onClick!();
    expect(onGrade).toHaveBeenCalledWith(11);
  });

  it('shows the boulder small in its colour, with the holder’s initials only when it isn’t yours', () => {
    const mine = html({ climb: climb() });
    expect(mine).toMatch(/<span[^>]*data-mini[^>]*background:oklch\(0\.660 [^>]*>V4</);
    expect(mine).not.toContain('data-holder');
    const theirs = html({ climb: climb({ claimedBy: 'jo' }), holderInitials: 'JR' });
    expect(theirs).toMatch(/data-holder[^>]*>JR</);
    expect(html()).toMatch(/<span[^>]*data-mini[^>]*border[^>]*><\/span>/);
  });
});
