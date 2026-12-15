import { describe, expect, it } from 'vitest';
import { faceShapes, shapePoints, wallPaint } from './wallColours';

describe('wallPaint', () => {
  it('gives each Silver Street structure its colourway, by Plastic or shown name', () => {
    expect(wallPaint('sst', 'Zone 6').base).toEqual(wallPaint('sst', 'Wave Wall 4').base);
    expect(wallPaint('sst', 'Zone 15').base).toEqual(wallPaint('sst', 'Arch').base);
    expect(wallPaint('sst', 'Zone 6').base).not.toEqual(wallPaint('sst', 'Zone 15').base);
  });
  it('keeps the live paint values and gives Katy and Memorial the plain fallback', () => {
    expect(wallPaint('sst', 'Zone 6').base).toEqual(['#658591', '#4B6670']);
    expect(wallPaint('sst', 'Zone 15').base).toEqual(['#559A8D', '#487B6C']);
    expect(wallPaint('sst', 'Starboard').base).toEqual(['#DDE2DE', '#D9D9D0']);
    expect(wallPaint('katy', 'Zone 6')).toEqual(wallPaint('memorial', 'Zone 6'));
  });
  it('keeps Pearl and gyms with no colourway free of shapes', () => {
    expect(faceShapes(wallPaint('sst', 'Portside'), '0.0', 200)).toEqual([]);
    expect(faceShapes(wallPaint('memorial', 'Zone 6'), '0.0', 200)).toEqual([]);
  });
});

describe('faceShapes', () => {
  const paint = wallPaint('sst', 'Zone 15');
  it('leaves a short face plain and keeps every corner on the face', () => {
    expect(faceShapes(paint, '0.1', 10)).toEqual([]);
    const shapes = [0, 1, 2, 3].flatMap((e) => faceShapes(paint, `0.${e}`, 140));
    expect(shapes.some((s) => s.paint === 'white')).toBe(true);
    expect(shapes.some((s) => s.paint === 'grey')).toBe(true);
    for (const s of shapes) for (const t of s.uv) expect(t >= 0 && t <= 1).toBe(true);
  });
  it('places a shape by its corners in the face frame', () => {
    const face = [[0, 100], [100, 100], [100, 0], [0, 0]] as const;
    expect(shapePoints(face, [0, 0, 1, 0, 0.5, 1])).toBe('0.0,100.0 100.0,100.0 50.0,0.0');
  });
});
