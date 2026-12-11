import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GradeSquircle, gradeInk } from './GradeSquircle';

describe('GradeSquircle', () => {
  it('picks dark text on light holds and white on dark ones', () => {
    expect(gradeInk('#F5D90A')).toBe('#16141C'); // yellow
    expect(gradeInk('#FFFFFF')).toBe('#16141C'); // white
    expect(gradeInk('#16141C')).toBe('#FFFFFF'); // black
    expect(gradeInk('#7f0f7e')).toBe('#FFFFFF'); // purple
    expect(gradeInk('not-a-hex')).toBe('#16141C');
  });

  it('shows V? for an ungraded climb and a corner of the second colour', () => {
    const html = renderToStaticMarkup(<GradeSquircle grade="" hold="#E02424" hold2="#1E5BD8" />);
    expect(html).toContain('>V?<');
    expect(html).toContain('linear-gradient(135deg, #E02424 0 62%, #1E5BD8 62%)');
    expect(html).toContain('data-hold-dot');
  });

  it('falls back to the tile colour for an unknown hold colour', () => {
    const html = renderToStaticMarkup(<GradeSquircle grade="V2" hold="" />);
    expect(html).toContain('bg-tile');
    expect(html).not.toContain('style=');
  });
});
