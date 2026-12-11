import { describe, expect, it } from 'vitest';
import {
  SPRAY_WALLS_PER_GYM,
  SprayAngleSchema,
  SprayPublishSchema,
  SprayWallCreateSchema,
  SprayWallListSchema,
  SprayWallNameSchema,
  SprayWallPageSchema,
  SprayWallPatchSchema,
  sprayPhotoTypeOf,
} from './spray';

describe('spray wall names and angles', () => {
  it('trims a name and keeps 1 to 40 visible characters', () => {
    expect(SprayWallNameSchema.parse('  40° wall  ')).toBe('40° wall');
    expect(SprayWallNameSchema.safeParse('x'.repeat(40)).success).toBe(true);
    expect(SprayWallNameSchema.safeParse('x'.repeat(41)).success).toBe(false);
    expect(SprayWallNameSchema.safeParse('').success).toBe(false);
    expect(SprayWallNameSchema.safeParse('   ').success).toBe(false);
    expect(SprayWallNameSchema.safeParse('a​b').success).toBe(false);
    expect(SprayWallNameSchema.safeParse('a\u0007b').success).toBe(false);
  });

  it('takes whole degrees from 0 to 70', () => {
    for (const ok of [0, 30, 40, 70]) expect(SprayAngleSchema.safeParse(ok).success).toBe(true);
    for (const bad of [-1, 71, 40.5, '40', null]) expect(SprayAngleSchema.safeParse(bad).success).toBe(false);
  });
});

describe('spray bodies', () => {
  it('create needs a name and an angle; symmetric defaults to false', () => {
    expect(SprayWallCreateSchema.parse({ name: ' A ', angleDeg: 40 })).toEqual({ name: 'A', angleDeg: 40, symmetric: false });
    expect(SprayWallCreateSchema.safeParse({ name: 'A' }).success).toBe(false);
    expect(SprayWallCreateSchema.safeParse({ name: 'A', angleDeg: 71 }).success).toBe(false);
  });

  it('patch needs at least one field', () => {
    expect(SprayWallPatchSchema.safeParse({}).success).toBe(false);
    expect(SprayWallPatchSchema.safeParse({ symmetric: false }).success).toBe(true);
    expect(SprayWallPatchSchema.safeParse({ angleDeg: 35 }).success).toBe(true);
    expect(SprayWallPatchSchema.safeParse({ name: '' }).success).toBe(false);
  });

  it('publish needs a photo uuid', () => {
    expect(SprayPublishSchema.safeParse({}).success).toBe(false);
    expect(SprayPublishSchema.safeParse({ photoId: 'nope' }).success).toBe(false);
    expect(SprayPublishSchema.safeParse({ photoId: '3f2b8c1e-5d4a-4b6e-9a7c-1d2e3f4a5b6c' }).success).toBe(true);
  });
});

describe('sprayPhotoTypeOf', () => {
  it('lower-cases, drops parameters and knows three types', () => {
    expect(sprayPhotoTypeOf('IMAGE/JPEG; charset=x')).toBe('image/jpeg');
    expect(sprayPhotoTypeOf('image/png')).toBe('image/png');
    expect(sprayPhotoTypeOf(' image/webp ')).toBe('image/webp');
    expect(sprayPhotoTypeOf('image/gif')).toBeNull();
    expect(sprayPhotoTypeOf('image/svg+xml')).toBeNull();
    expect(sprayPhotoTypeOf('text/html')).toBeNull();
    expect(sprayPhotoTypeOf('constructor')).toBeNull();
    expect(sprayPhotoTypeOf('')).toBeNull();
  });
});

describe('SprayWallListSchema', () => {
  const wall = (n: number) => ({ id: `w${n}`, name: `W${n}`, angleDeg: 30, symmetric: false, status: 'published', photo: null, problemCount: 0 });
  it('refuses more walls than a gym may have', () => {
    const list = (n: number) => ({ canEdit: false, canAdd: false, walls: Array.from({ length: n }, (_, i) => wall(i)) });
    expect(SprayWallListSchema.safeParse(list(SPRAY_WALLS_PER_GYM)).success).toBe(true);
    expect(SprayWallListSchema.safeParse(list(3)).success).toBe(false);
  });
});

describe('SprayWallPageSchema', () => {
  const page = { gym: { slug: 's', name: 'S' }, wall: { id: 'w', name: 'W', angleDeg: 30, symmetric: false, status: 'published', photo: null }, canEdit: true, draftPhoto: null, angleLocked: true };
  it('needs pastCount and reset (null allowed)', () => {
    expect(SprayWallPageSchema.safeParse({ ...page, pastCount: 0, reset: null }).success).toBe(true);
    expect(SprayWallPageSchema.safeParse({ ...page, pastCount: 2, reset: { problems: 2, sends: 0, drafts: 1 } }).success).toBe(true);
    expect(SprayWallPageSchema.safeParse({ ...page, reset: null }).success).toBe(false);
    expect(SprayWallPageSchema.safeParse({ ...page, pastCount: 0 }).success).toBe(false);
    expect(SprayWallPageSchema.safeParse({ ...page, pastCount: -1, reset: null }).success).toBe(false);
    expect(SprayWallPageSchema.safeParse({ ...page, pastCount: 0, reset: { problems: 1, sends: 0 } }).success).toBe(false);
  });
});
