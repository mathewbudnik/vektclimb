import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

// SegmentFill's transition is read off the props motion.span is given.
const spans: Record<string, unknown>[] = [];
vi.mock('motion/react', () => ({
  useReducedMotion: () => false,
  motion: {
    span: (props: Record<string, unknown>) => {
      spans.push(props);
      return null;
    },
  },
}));

import { HOUSE_CURVE } from './curves';
import { fieldInput } from './field';
import { SegmentFill } from './Segmented';
import { TryAgain } from './TryAgain';
import { input, select } from '../setter/fields';

describe('the shared pieces (D30)', () => {
  it('slides the segment fill on the house curve, not a spring', () => {
    spans.length = 0;
    renderToStaticMarkup(<SegmentFill group="g" />);
    const transition = spans[0]!.transition as { type?: string };
    expect(transition).toBe(HOUSE_CURVE);
    expect(transition.type).not.toBe('spring');
  });

  it('draws Try again as one 44 px glass pill named retry', () => {
    const html = renderToStaticMarkup(<TryAgain onTap={() => {}} />);
    expect(html).toContain('data-control="retry"');
    expect(html).toMatch(/class="[^"]*vekt-glass[^"]*h-11/);
    expect(html).toContain('Try again');
  });

  it('gives the setter its inputs and selects from the one text field', () => {
    expect(input).toBe(fieldInput);
    expect(select).toBe(fieldInput);
    expect(fieldInput).toContain('disabled:opacity-50');
  });
});
