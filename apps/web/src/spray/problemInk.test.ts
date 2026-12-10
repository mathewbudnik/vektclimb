import { describe, expect, it } from 'vitest';
import { DIM_OPACITY, HALO_DARK, HALO_LIGHT, ROLE_INK, contrast, dimmedWall } from './problemInk';

describe('contrast (WCAG)', () => {
  it('is 21 for black on white and 1 for the same colour', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#4ade80', '#4ade80')).toBeCloseTo(1, 5);
  });
  it('is symmetric', () => {
    expect(contrast('#22d3ee', '#000')).toBeCloseTo(contrast('#000', '#22d3ee'), 9);
  });
});

describe('role marks read on any wall', () => {
  // A mark is a light halo, then a dark halo, then the ink. The ink is always beside the dark halo, and the dark halo beside the
  // light one, so the photo (white, grey or black) only ever touches a ring that is 3:1 or better against its neighbour.
  it('every ink is at least 3:1 against the dark halo', () => {
    for (const [role, ink] of Object.entries(ROLE_INK)) expect(contrast(ink, HALO_DARK), role).toBeGreaterThanOrEqual(3);
  });
  it('the two halos are at least 3:1 against each other', () => {
    expect(contrast(HALO_DARK, HALO_LIGHT)).toBeGreaterThanOrEqual(3);
  });
  it('the outer halo against a white, mid-grey and black wall: one of the two halos is always 3:1 off it', () => {
    for (const wall of ['#ffffff', '#808080', '#000000']) expect(Math.max(contrast(HALO_DARK, wall), contrast(HALO_LIGHT, wall)), wall).toBeGreaterThanOrEqual(3);
  });
  it('dimmedWall is the wall grey under 45% black', () => {
    expect(dimmedWall(200)).toBe('#6e6e6e');
    expect(dimmedWall(0)).toBe('#000000');
  });
  it('every ink is 3:1 or better against a pale (220) and a mid (120) wall under the dim', () => {
    for (const grey of [220, 120])
      for (const [role, ink] of Object.entries(ROLE_INK)) expect(contrast(ink, dimmedWall(grey)), `${role} at ${grey}`).toBeGreaterThanOrEqual(3);
  });
  it('the dim is the ruled 45%', () => {
    expect(DIM_OPACITY).toBe(0.45);
  });
  it('the four inks differ from each other', () => {
    expect(new Set(Object.values(ROLE_INK)).size).toBe(4);
  });
});
