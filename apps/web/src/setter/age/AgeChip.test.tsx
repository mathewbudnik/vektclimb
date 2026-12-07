import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AgeChip } from './AgeChip';

const html = (ageDays: number | null, rotationWeeks: number) => renderToStaticMarkup(<AgeChip ageDays={ageDays} rotationWeeks={rotationWeeks} where="due" />);

describe('AgeChip', () => {
  it('shows nothing under half the rotation', () => expect(html(27, 8)).toBe(''));
  it('shows nothing when nothing is up or the wall has no rotation', () => {
    expect(html(null, 8)).toBe('');
    expect(html(300, 0)).toBe('');
  });
  it('orange with the age in words from half the rotation', () => {
    const out = html(28, 8);
    expect(out).toContain('data-age="orange"');
    expect(out).toContain('4 weeks up');
    expect(out).toContain('over half its 8-week rotation');
  });
  it('red with the age in words at the rotation', () => {
    const out = html(63, 8);
    expect(out).toContain('data-age="red"');
    expect(out).toContain('9 weeks up');
    expect(out).toContain('past its 8-week rotation');
  });
});

describe('AgeChip on other screens', () => {
  it('the wall, board and calendar chips show the words as the chip itself', () => {
    for (const where of ['wall', 'board', 'calendar'] as const) {
      const out = renderToStaticMarkup(<AgeChip ageDays={40} rotationWeeks={8} where={where} />);
      expect(out).toContain('data-age="orange"');
      expect(out).toContain('5 weeks up<span class="sr-only">');
    }
  });
});

describe('AgeChip for slow walls and ropes', () => {
  const at = (ageDays: number, rotationWeeks: number, limitWeeks: number | undefined, where: 'due' | 'wall') =>
    renderToStaticMarkup(<AgeChip ageDays={ageDays} rotationWeeks={rotationWeeks} limitWeeks={limitWeeks} where={where} />);
  it('a slow wall shows its age in grey words on the wall screen, nothing on What’s due', () => {
    const out = at(300, 0, undefined, 'wall');
    expect(out).toContain('data-age="slow"');
    expect(out).toContain('42 weeks up');
    expect(at(300, 0, undefined, 'due')).toBe('');
  });
  it('a rope wall past its aim says so in the chip itself', () => {
    const out = at(91, 12, 16, 'wall');
    expect(out).toContain('data-age="orange"');
    expect(out).toContain('13 weeks up, past the 12-week aim');
  });
  it('a rope wall under its aim is orange from half of it, red at the limit', () => {
    expect(at(41, 12, 16, 'wall')).toBe('');
    expect(at(50, 12, 16, 'wall')).toContain('over half the 12-week aim');
    expect(at(112, 12, 16, 'wall')).toContain('data-age="red"');
    expect(at(112, 12, 16, 'wall')).toContain('past the 16-week limit');
  });
});
