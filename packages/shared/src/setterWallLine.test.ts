import { describe, expect, it } from 'vitest';
import { carryPin, clampToFrame, faceOf, midpoint, moveLine, turnLine, type LinePt } from './setterWallLine';

const near = (a: LinePt, b: LinePt, tol = 0.11) => {
  expect(Math.abs(a[0] - b[0])).toBeLessThanOrEqual(tol);
  expect(Math.abs(a[1] - b[1])).toBeLessThanOrEqual(tol);
};
const line: LinePt[] = [[0, 0], [100, 0]];

describe('carryPin', () => {
  it('keeps a pin at the middle of a 2-point line at the middle of the moved line', () => {
    expect(carryPin(line, moveLine(line, 20, 30), [50, 0])).toEqual([70, 30]);
  });

  it('keeps a pin 1 unit to the left of the line 1 unit to the left after a 90 degree turn', () => {
    const turned = turnLine(line, 90);
    const p = carryPin(line, turned, [50, 1]);
    // the turned line runs straight down through (50, 0); its left side is the side the old left side turned to
    near(p, [49, 0]);
  });

  it('keeps a pin past the end the same distance beyond the end', () => {
    // 50 past the end of a 100-long line; the new line is 200 long and runs down, so it lands 50 below its end
    near(carryPin(line, [[0, 0], [0, 200]], [150, 0]), [0, 250]);
    near(carryPin(line, [[0, 0], [0, 200]], [-20, 3]), [-3, -20]);
  });

  it('returns a pin past the end after a 90 and then a -90 turn', () => {
    const there = turnLine(line, 90);
    const back = turnLine(there, -90);
    const pin: LinePt = [130, 4];
    near(carryPin(there, back, carryPin(line, there, pin)), pin);
  });

  it('puts the pin at the same share along a bent line', () => {
    const bent: LinePt[] = [[0, 0], [100, 0], [100, 100]];
    near(carryPin(bent, moveLine(bent, 5, 5), [100, 0]), [105, 5]);
  });

  it('returns a pin to where it was after a 90 and then a -90 turn', () => {
    const there = turnLine(line, 90);
    const back = turnLine(there, -90);
    near(back[0]!, line[0]!);
    near(back[1]!, line[1]!);
    const pin: LinePt = [30, 2];
    near(carryPin(there, back, carryPin(line, there, pin)), pin);
  });
});

describe('moveLine and turnLine', () => {
  it('moves every point and rounds to 0.1', () => {
    expect(moveLine([[0.04, 0], [10, 10]], 1, -1)).toEqual([[1, -1], [11, 9]]);
  });

  it('turns about the middle of the line', () => {
    const t = turnLine(line, 90);
    near(t[0]!, [50, -50]);
    near(t[1]!, [50, 50]);
    expect(midpoint(line)).toEqual([50, 0]);
  });
});

describe('lines with fewer than two points', () => {
  it('are returned as they are', () => {
    expect(turnLine([], 90)).toEqual([]);
    expect(moveLine([[1, 1]], 5, 5)).toEqual([[1, 1]]);
  });
});

describe('faceOf', () => {
  it('takes the face back out of a wall outline', () => {
    const outline: LinePt[] = [[0, 0], [10, 0], [10, 6], [0, 6], [0, 0]];
    expect(faceOf(outline)).toEqual([[0, 0], [10, 0]]);
  });
  it('leaves an open line alone', () => {
    expect(faceOf([[0, 0], [10, 0], [20, 5]])).toEqual([[0, 0], [10, 0], [20, 5]]);
  });
});

describe('clampToFrame', () => {
  it('keeps a point inside the gym frame, rounded to 0.1', () => {
    expect(clampToFrame([-5, 700.04])).toEqual([0, 600]);
    expect(clampToFrame([12.34, 56.78])).toEqual([12.3, 56.8]);
  });
});
