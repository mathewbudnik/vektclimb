// S1: inspectImage reads size and strips metadata from bytes alone, and refuses anything that is not exactly one image.
import { describe, expect, it } from 'vitest';
import { inspectImage } from '../src/spray/image';
import { COMMENT_MARK, concat, indexOfBytes, jpeg, jpegSegment, png, webp } from './spray-images';

const ok = (r: ReturnType<typeof inspectImage>) => {
  if (!r.ok) throw new Error(`expected ok, got ${r.error}`);
  return r;
};
const refused = (r: ReturnType<typeof inspectImage>) => (r.ok ? 'ok' : r.error);
const has = (b: Uint8Array, s: string) => indexOfBytes(b, s) >= 0;
const end = (b: Uint8Array) => [b[b.length - 2], b[b.length - 1]];

describe('inspectImage: JPEG', () => {
  it('reads the size and returns the bytes', () => {
    const src = jpeg({ w: 640, h: 480 });
    const r = ok(inspectImage(src));
    expect([r.type, r.width, r.height]).toEqual(['image/jpeg', 640, 480]);
    expect(r.bytes).toEqual(src);
  });

  it('reads a progressive JPEG (SOF2)', () => {
    const r = ok(inspectImage(jpeg({ w: 1024, h: 768, sof: 2 })));
    expect([r.width, r.height]).toEqual([1024, 768]);
  });

  it('drops EXIF (APP1) and comment segments, keeps the rest, and the result is still one image', () => {
    const r = ok(inspectImage(jpeg({ w: 640, h: 480, exif: true, comment: true })));
    expect(has(r.bytes, 'Exif')).toBe(false);
    expect(has(r.bytes, COMMENT_MARK)).toBe(false);
    expect(has(r.bytes, 'JFIF')).toBe(true);
    expect([r.bytes[0], r.bytes[1]]).toEqual([0xff, 0xd8]);
    expect(end(r.bytes)).toEqual([0xff, 0xd9]);
    const again = ok(inspectImage(r.bytes));
    expect([again.width, again.height]).toEqual([640, 480]);
  });

  it('drops an IPTC (APP13) segment', () => {
    const src = jpeg({ w: 640, h: 480 });
    const withIptc = concat(src.slice(0, 2), jpegSegment(0xed, 'Photoshop 3.0 caption-secret'), src.slice(2));
    expect(has(ok(inspectImage(withIptc)).bytes, 'caption-secret')).toBe(false);
  });

  it('keeps HTML hidden in an APP0 segment (the photo route defends with headers)', () => {
    const r = ok(inspectImage(jpeg({ w: 640, h: 480, app0Text: '<html><script>1</script>' })));
    expect(has(r.bytes, '<html>')).toBe(true);
  });

  it('treats FF D9 inside a kept segment as data, not the end', () => {
    expect(ok(inspectImage(jpeg({ w: 640, h: 480, app0Text: new Uint8Array([0x78, 0xff, 0xd9, 0x79]) }))).width).toBe(640);
  });

  it('refuses bytes after the end marker, even when they end with another FF D9', () => {
    expect(refused(inspectImage(jpeg({ w: 640, h: 480, trailing: '<html>hi</html>' })))).toBe('not_image');
    expect(refused(inspectImage(jpeg({ w: 640, h: 480, trailing: new Uint8Array([0x3c, 0x68, 0xff, 0xd9]) })))).toBe('not_image');
    expect(refused(inspectImage(jpeg({ w: 640, h: 480, trailing: new Uint8Array([0]) })))).toBe('not_image');
  });

  it('refuses a truncated file, a segment that runs past the end, and a missing SOF', () => {
    const src = jpeg({ w: 640, h: 480 });
    expect(refused(inspectImage(src.slice(0, src.length - 2)))).toBe('not_image');
    expect(refused(inspectImage(src.slice(0, 20)))).toBe('not_image');
    expect(refused(inspectImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0xff, 0xff, 1, 2, 3])))).toBe('not_image');
    expect(refused(inspectImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00])))).toBe('not_image');
    const noSof = concat(new Uint8Array([0xff, 0xd8]), jpegSegment(0xda, new Uint8Array([3, 1, 0, 2, 0x11, 3, 0x11, 0, 63, 0])), new Uint8Array([1, 2, 3, 0xff, 0xd9]));
    expect(refused(inspectImage(noSof))).toBe('not_image');
  });
});

describe('inspectImage: PNG', () => {
  it('reads the size', () => {
    const src = png({ w: 800, h: 600 });
    const r = ok(inspectImage(src));
    expect([r.type, r.width, r.height]).toEqual(['image/png', 800, 600]);
    expect(r.bytes).toEqual(src);
  });

  it('drops text and EXIF chunks', () => {
    const r = ok(inspectImage(png({ w: 800, h: 600, text: true, exif: true })));
    expect(has(r.bytes, 'tEXt')).toBe(false);
    expect(has(r.bytes, 'eXIf')).toBe(false);
    expect(has(r.bytes, COMMENT_MARK)).toBe(false);
    expect(has(r.bytes, 'IDAT')).toBe(true);
    expect(ok(inspectImage(r.bytes)).width).toBe(800);
  });

  it('refuses bytes after IEND, a missing IEND, and IHDR not first', () => {
    expect(refused(inspectImage(png({ w: 800, h: 600, trailing: '<html>' })))).toBe('not_image');
    expect(refused(inspectImage(png({ w: 800, h: 600, iend: false })))).toBe('not_image');
    expect(refused(inspectImage(png({ w: 800, h: 600, ihdrFirst: false })))).toBe('not_image');
  });
});

describe('inspectImage: WebP', () => {
  it.each(['VP8', 'VP8L', 'VP8X'] as const)('reads a %s size', (kind) => {
    const r = ok(inspectImage(webp({ w: 1000, h: 700, kind })));
    expect([r.type, r.width, r.height]).toEqual(['image/webp', 1000, 700]);
  });

  it('refuses EXIF and XMP chunks as metadata, without stripping', () => {
    expect(refused(inspectImage(webp({ w: 1000, h: 700, kind: 'VP8X', exif: true })))).toBe('metadata');
    expect(refused(inspectImage(webp({ w: 1000, h: 700, kind: 'VP8X', xmp: true })))).toBe('metadata');
  });

  it('refuses a RIFF size that does not match the file', () => {
    expect(refused(inspectImage(webp({ w: 1000, h: 700, kind: 'VP8', badSize: true })))).toBe('not_image');
    const src = webp({ w: 1000, h: 700, kind: 'VP8' });
    expect(refused(inspectImage(concat(src, new Uint8Array([0, 0]))))).toBe('not_image');
  });
});

describe('inspectImage: everything else', () => {
  it('refuses random bytes, empty input, text and a GIF', () => {
    expect(refused(inspectImage(new Uint8Array()))).toBe('not_image');
    expect(refused(inspectImage(new TextEncoder().encode('<html></html>')))).toBe('not_image');
    expect(refused(inspectImage(new TextEncoder().encode('GIF89a\u0001\u0000\u0001\u0000')))).toBe('not_image');
    expect(refused(inspectImage(Uint8Array.from({ length: 500 }, (_, i) => (i * 37 + 11) & 0xff)))).toBe('not_image');
  });
});
