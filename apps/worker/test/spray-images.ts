// Tiny JPEG, PNG and WebP byte builders for the spray tests. They make well-formed files by structure only; nothing decodes them.
const enc = new TextEncoder();
const bytes = (...parts: (number | number[] | Uint8Array | string)[]): Uint8Array => {
  const out: number[] = [];
  for (const p of parts) {
    if (typeof p === 'number') out.push(p);
    else if (typeof p === 'string') out.push(...enc.encode(p));
    else out.push(...p);
  }
  return Uint8Array.from(out);
};
const be16 = (n: number) => [(n >> 8) & 0xff, n & 0xff];
const be32 = (n: number) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
const le16 = (n: number) => [n & 0xff, (n >> 8) & 0xff];
const le32 = (n: number) => [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff];

export const EXIF_MARK = 'Exif\0\0GPSLatitude=29.77';
export const COMMENT_MARK = 'shot-by-secret-phone';

/** A JPEG segment: FF marker, a 2-byte length that counts itself, then the data. */
export const jpegSegment = (marker: number, data: Uint8Array | string) => {
  const d = typeof data === 'string' ? enc.encode(data) : data;
  return bytes(0xff, marker, be16(d.length + 2), d);
};

export type JpegOpts = { w: number; h: number; exif?: boolean; comment?: boolean; app0Text?: string | Uint8Array; trailing?: Uint8Array | string; sof?: 0 | 2 };
export function jpeg(o: JpegOpts): Uint8Array {
  const sofData = bytes(8, be16(o.h), be16(o.w), 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1);
  const sosData = bytes(3, 1, 0, 2, 0x11, 3, 0x11, 0, 63, 0);
  return bytes(
    0xff, 0xd8,
    jpegSegment(0xe0, bytes('JFIF\0', 1, 1, 0, be16(1), be16(1), 0, 0, o.app0Text ?? '')),
    o.exif ? jpegSegment(0xe1, EXIF_MARK) : [],
    o.comment ? jpegSegment(0xfe, COMMENT_MARK) : [],
    jpegSegment(o.sof === 2 ? 0xc2 : 0xc0, sofData),
    jpegSegment(0xda, sosData),
    // scan data: stuffed FF 00 and a restart marker are both part of it
    [0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56, 0x78],
    0xff, 0xd9,
    o.trailing ?? [],
  );
}

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
export const pngChunk = (type: string, data: Uint8Array | string = '') => {
  const d = typeof data === 'string' ? enc.encode(data) : data;
  return bytes(be32(d.length), type, d, be32(0));
};
export type PngOpts = { w: number; h: number; idat?: boolean; actl?: boolean; text?: boolean; exif?: boolean; trailing?: Uint8Array | string; ihdrFirst?: boolean; iend?: boolean };
export function png(o: PngOpts): Uint8Array {
  const ihdr = pngChunk('IHDR', bytes(be32(o.w), be32(o.h), 8, 2, 0, 0, 0));
  const body = [
    o.text ? pngChunk('tEXt', `Comment\0${COMMENT_MARK}`) : [],
    o.exif ? pngChunk('eXIf', EXIF_MARK) : [],
    o.actl ? pngChunk('acTL', bytes(be32(2), be32(0))) : [],
    o.idat === false ? [] : pngChunk('IDAT', bytes(1, 2, 3, 4, 5, 6)),
  ];
  const iend = o.iend === false ? [] : pngChunk('IEND');
  return o.ihdrFirst === false
    ? bytes(PNG_SIG, ...body, ihdr, iend, o.trailing ?? [])
    : bytes(PNG_SIG, ihdr, ...body, iend, o.trailing ?? []);
}

const riffChunk = (type: string, data: Uint8Array) => bytes(type, le32(data.length), data, data.length % 2 ? [0] : []);
export type WebpOpts = { w: number; h: number; kind: 'VP8' | 'VP8L' | 'VP8X'; exif?: boolean; xmp?: boolean; badSize?: boolean; animFlag?: boolean; animChunk?: 'ANIM' | 'ANMF' };
export function webp(o: WebpOpts): Uint8Array {
  const vp8 = bytes(0x10, 0, 0, 0x9d, 0x01, 0x2a, le16(o.w & 0x3fff), le16(o.h & 0x3fff), 1, 2, 3, 4);
  const w1 = o.w - 1;
  const h1 = o.h - 1;
  const packed = (w1 & 0x3fff) | ((h1 & 0x3fff) << 14);
  const vp8l = bytes(0x2f, le32(packed >>> 0), 1, 2, 3, 4);
  const vp8x = bytes((o.exif ? 0x08 : 0) | (o.animFlag ? 0x02 : 0), 0, 0, 0, le24(w1), le24(h1));
  const chunks =
    o.kind === 'VP8X'
      ? [riffChunk('VP8X', vp8x), riffChunk('VP8 ', vp8), o.exif ? riffChunk('EXIF', enc.encode(EXIF_MARK)) : [], o.xmp ? riffChunk('XMP ', enc.encode('<x/>')) : [], o.animChunk ? riffChunk(o.animChunk, bytes(0, 0, 0, 0, 0, 0)) : []]
      : [o.kind === 'VP8' ? riffChunk('VP8 ', vp8) : riffChunk('VP8L', vp8l), o.exif ? riffChunk('EXIF', enc.encode(EXIF_MARK)) : [], o.xmp ? riffChunk('XMP ', enc.encode('<x/>')) : [], o.animChunk ? riffChunk(o.animChunk, bytes(0, 0, 0, 0, 0, 0)) : []];
  const body = bytes('WEBP', ...chunks);
  return bytes('RIFF', le32(body.length + (o.badSize ? 4 : 0)), body);
}
const le24 = (n: number) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff];

export const indexOfBytes = (hay: Uint8Array, needle: string): number => {
  const n = enc.encode(needle);
  outer: for (let i = 0; i + n.length <= hay.length; i++) {
    for (let j = 0; j < n.length; j++) if (hay[i + j] !== n[j]) continue outer;
    return i;
  }
  return -1;
};
export const concat = (...parts: Uint8Array[]) => bytes(...parts);
