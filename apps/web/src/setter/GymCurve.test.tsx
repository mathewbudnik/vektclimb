import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GymCurve } from './GymCurve';

describe('GymCurve', () => {
  it('draws the climbs up now and says where they miss the targets', () => {
    const html = renderToStaticMarkup(<GymCurve standing={{ '3': 6, '4': 0 }} targets={{ '3': 1, '4': 1 }} />);
    expect(html).toContain('V3 6');
    expect(html).toContain('3 short at V4');
    expect(html).not.toContain('On target.');
  });
  it('says On target. when no grade is two or more off', () => {
    expect(renderToStaticMarkup(<GymCurve standing={{ '3': 3, '4': 2 }} targets={{ '3': 1, '4': 1 }} />)).toContain('On target.');
  });
  it('draws the bars alone when the gym has no targets', () => {
    const html = renderToStaticMarkup(<GymCurve standing={{ '3': 3 }} targets={null} />);
    expect(html).toContain('V3 3');
    expect(html).not.toContain('On target.');
  });
  it('says when nothing is up', () => {
    expect(renderToStaticMarkup(<GymCurve standing={{}} targets={{ '3': 1 }} />)).toContain('No boulders are up right now.');
  });
});
