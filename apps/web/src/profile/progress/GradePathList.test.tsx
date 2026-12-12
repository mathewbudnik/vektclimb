import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GradePathList } from './GradePathList';

const pyramid = { sends: 9, flashes: 1, hardest: 5, rows: [{ grade: 5, sends: 2, flashes: 0 }, { grade: 4, sends: 6, flashes: 1 }, { grade: 3, sends: 1, flashes: 0 }] };

describe('the grade path list', () => {
  it('rows V6 to V3, marks met with the check, and the next step lit on V5', () => {
    const html = renderToStaticMarkup(<GradePathList pyramid={pyramid} />);
    expect([...html.matchAll(/data-path-row="(\d+)"/g)].map((m) => m[1])).toEqual(['6', '5', '4', '3']);
    expect(html.match(/data-met=""/g)).toHaveLength(5);
    expect(html).toMatch(/data-path-row="5" data-path-next=""/);
    expect(html).toContain('2 of 5 sends');
  });
  it('nothing with no sends', () => {
    expect(renderToStaticMarkup(<GradePathList pyramid={{ sends: 0, flashes: 0, hardest: null, rows: [] }} />)).toBe('');
  });
});
