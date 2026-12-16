import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GymCurve, offLine } from './GymCurve';

describe('GymCurve', () => {
  it('draws the climbs up now and says where they miss the targets', () => {
    const html = renderToStaticMarkup(<GymCurve standing={{ '3': 6, '4': 0 }} targets={{ '3': 1, '4': 1 }} />);
    expect(html).toContain('V3 6');
    expect(html).toContain('3 short at V4');
    expect(html).not.toContain('On target.');
    expect(html).not.toContain('<polyline');
  });
  it('in its quiet form draws the targets as one line and names the grades off on one line', () => {
    const html = renderToStaticMarkup(<GymCurve quiet standing={{ '3': 6, '4': 0 }} targets={{ '3': 1, '4': 1 }} />);
    expect(html).toContain('<polyline');
    expect(html).toContain('Short at V4 · over at V3');
    expect(html).not.toContain('3 short at V4');
  });
  it('says On target. when no grade is two or more off', () => {
    expect(renderToStaticMarkup(<GymCurve standing={{ '3': 3, '4': 2 }} targets={{ '3': 1, '4': 1 }} />)).toContain('On target.');
  });
  it('draws the bars alone when the gym has no targets', () => {
    const html = renderToStaticMarkup(<GymCurve standing={{ '3': 3 }} targets={null} />);
    expect(html).toContain('V3 3');
    expect(html).not.toContain('On target.');
  });
  it('gives a targeted grade past V10 its own column even with nothing up there', () => {
    const html = renderToStaticMarkup(<GymCurve standing={{ '3': 5 }} targets={{ '3': 1, '12': 1 }} />);
    expect(html).toContain('>V12<');
    expect(html).toContain('2 short at V12');
  });
  it('names the grades off the curve on one line', () => {
    expect(offLine({ '0': 1, '1': 1, '2': 1 }, { '0': 0, '1': 6, '2': 0 })).toBe('Short at V0, V2 · over at V1');
    expect(offLine({ '0': 1, '1': 1 }, { '0': 6, '1': 0 })).toBe('Short at V1 · over at V0');
    expect(offLine({ '0': 1, '1': 1 }, { '0': 1, '1': 1 })).toBe('On target.');
  });
  it('splits each bar into its colours, with their numbers behind a tap', () => {
    const seg = (key: string, count: number) => ({ key, name: key, hex: '#ffffff', hex2: null, count });
    const html = renderToStaticMarkup(<GymCurve quiet standing={{ '3': 3 }} targets={null} segments={{ '3': [seg('Red', 2), seg('Blue', 1)] }} />);
    expect(html).toContain('data-stack="3"');
    expect(html.match(/flex:2 1 0px|flex:1 1 0px/g)).toHaveLength(2);
    expect(html).toContain('aria-label="V3: 3 up"');
  });
  it('says when nothing is up', () => {
    expect(renderToStaticMarkup(<GymCurve standing={{}} targets={{ '3': 1 }} />)).toContain('No boulders are up right now.');
  });
});
