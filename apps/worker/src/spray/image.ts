// S1: look at an uploaded photo's bytes without decoding any pixels. Checks the file really is exactly one JPEG, PNG or WebP (magic bytes
// and structure, nothing after the end marker), reads its size, and cuts metadata (EXIF, GPS, IPTC, comments, text) out of JPEG and PNG.
// A WebP that carries EXIF or XMP is refused rather than rewritten. The size limits are the route's to apply.

export type Inspected =
  | { ok: true; type: 'image/jpeg' | 'image/png' | 'image/webp'; width: number; height: number; bytes: Uint8Array } // bytes = stripped copy
  | { ok: false; error: 'not_image' | 'metadata' };

const NOT_IMAGE = { ok: false, error: 'not_image' } as const;
const be16 = (b: Uint8Array, i: number) => (b[i]! << 8) | b[i + 1]!;
const be32 = (b: Uint8Array, i: number) => ((b[i]! << 24) | (b[i + 1]! << 16) | (b[i + 2]! << 8) | b[i + 3]!) >>> 0;
const le16 = (b: Uint8Array, i: number) => b[i]! | (b[i + 1]! << 8);
const le24 = (b: Uint8Array, i: number) => b[i]! | (b[i + 1]! << 8) | (b[i + 2]! << 16);
const le32 = (b: Uint8Array, i: number) => (b[i]! | (b[i + 1]! << 8) | (b[i + 2]! << 16) | (b[i + 3]! << 24)) >>> 0;
const ascii = (b: Uint8Array, i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));

function join(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

const ICC = 'ICC_PROFILE\0';
/** Kept: APP0 (JFIF), an ICC profile in APP2, APP14 (Adobe colour). Everything else in APP1..APP15 (EXIF, XMP, MPF, IPTC, vendor data) and COM goes. */
const keepJpegSegment = (b: Uint8Array, m: number, at: number, end: number): boolean => {
  if (m === 0xfe) return false;
  if (m === 0xe0 || m === 0xee) return true;
  if (m === 0xe2) return end - at >= ICC.length && ascii(b, at, ICC.length) === ICC;
  return !(m >= 0xe1 && m <= 0xef);
};
const SOF = new Set([0xc0, 0xc1, 0xc2]);

function inspectJpeg(b: Uint8Array): Inspected {
  const n = b.length;
  const out: Uint8Array[] = [b.subarray(0, 2)];
  let width = 0;
  let height = 0;
  let scanned = false;
  let i = 2;
  for (;;) {
    // A marker boundary: FF, then the marker byte. Extra FF bytes before it are fill and are left out.
    while (b[i] === 0xff && b[i + 1] === 0xff) i += 1;
    if (i + 2 > n || b[i] !== 0xff) return NOT_IMAGE;
    const m = b[i + 1]!;
    if (m === 0xd9) {
      // The end of the image must be the end of the file, and a scan must have come first.
      if (!scanned || i + 2 !== n) return NOT_IMAGE;
      out.push(b.subarray(i, n));
      return { ok: true, type: 'image/jpeg', width, height, bytes: join(out) };
    }
    if (m === 0xd8 || m === 0x00) return NOT_IMAGE;
    if (m === 0x01 || (m >= 0xd0 && m <= 0xd7)) {
      out.push(b.subarray(i, i + 2));
      i += 2;
      continue;
    }
    if (i + 4 > n) return NOT_IMAGE;
    const len = be16(b, i + 2);
    const end = i + 2 + len;
    if (len < 2 || end > n) return NOT_IMAGE;
    if (SOF.has(m)) {
      if (len < 8 || width) return NOT_IMAGE; // a second frame header is not a normal file
      height = be16(b, i + 5);
      width = be16(b, i + 7);
      if (!width || !height) return NOT_IMAGE;
    }
    if (keepJpegSegment(b, m, i + 4, end)) out.push(b.subarray(i, end));
    i = end;
    if (m !== 0xda) continue;

    // Scan data runs to the next real marker. Inside it FF is followed only by 00 (a stuffed byte) or a restart marker.
    if (!width) return NOT_IMAGE;
    scanned = true;
    let j = i;
    while (j < n) {
      if (b[j] !== 0xff) {
        j += 1;
        continue;
      }
      const next = b[j + 1];
      if (next === undefined) return NOT_IMAGE;
      if (next === 0x00 || (next >= 0xd0 && next <= 0xd7)) j += 2;
      else if (next === 0xff) j += 1;
      else break;
    }
    if (j >= n) return NOT_IMAGE;
    out.push(b.subarray(i, j));
    i = j;
  }
}

const DROPPED_PNG = new Set(['eXIf', 'tEXt', 'iTXt', 'zTXt']);

function inspectPng(b: Uint8Array): Inspected {
  const n = b.length;
  const out: Uint8Array[] = [b.subarray(0, 8)];
  let width = 0;
  let height = 0;
  let data = false;
  let pos = 8;
  while (pos + 12 <= n) {
    const len = be32(b, pos);
    const end = pos + 12 + len;
    if (end > n) return NOT_IMAGE;
    const type = ascii(b, pos + 4, 4);
    if (pos === 8) {
      if (type !== 'IHDR' || len !== 13) return NOT_IMAGE;
      width = be32(b, pos + 8);
      height = be32(b, pos + 12);
      if (!width || !height) return NOT_IMAGE;
    }
    if (type === 'acTL') return NOT_IMAGE; // animated
    if (type === 'IDAT') data = true;
    if (!DROPPED_PNG.has(type)) out.push(b.subarray(pos, end));
    if (type === 'IEND') {
      if (end !== n || !data) return NOT_IMAGE;
      return { ok: true, type: 'image/png', width, height, bytes: join(out) };
    }
    pos = end;
  }
  return NOT_IMAGE;
}

function inspectWebp(b: Uint8Array): Inspected {
  const n = b.length;
  if (n < 20 || le32(b, 4) !== n - 8) return NOT_IMAGE;
  let width = 0;
  let height = 0;
  let metadata = false;
  let pos = 12;
  while (pos < n) {
    if (pos + 8 > n) return NOT_IMAGE;
    const type = ascii(b, pos, 4);
    const size = le32(b, pos + 4);
    const at = pos + 8;
    const next = at + size + (size & 1);
    if (next > n) return NOT_IMAGE;
    if (type === 'ANIM' || type === 'ANMF') return NOT_IMAGE; // animated
    if (type === 'VP8X' && size >= 1 && b[at]! & 0x02) return NOT_IMAGE;
    if (type === 'EXIF' || type === 'XMP ') metadata = true;
    if (!width && type === 'VP8 ' && size >= 10 && b[at + 3] === 0x9d && b[at + 4] === 0x01 && b[at + 5] === 0x2a) {
      width = le16(b, at + 6) & 0x3fff;
      height = le16(b, at + 8) & 0x3fff;
    } else if (!width && type === 'VP8L' && size >= 5 && b[at] === 0x2f) {
      const bits = le32(b, at + 1);
      width = (bits & 0x3fff) + 1;
      height = ((bits >>> 14) & 0x3fff) + 1;
    } else if (!width && type === 'VP8X' && size >= 10) {
      width = le24(b, at + 4) + 1;
      height = le24(b, at + 7) + 1;
    }
    pos = next;
  }
  if (!width || !height) return NOT_IMAGE;
  if (metadata) return { ok: false, error: 'metadata' };
  return { ok: true, type: 'image/webp', width, height, bytes: b.slice() };
}

/** What the bytes are, how big, and a copy with metadata cut out. Never throws and never reads past the end. */
export function inspectImage(input: Uint8Array): Inspected {
  const b = input;
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return inspectJpeg(b);
  if (b.length >= 8 && b[0] === 0x89 && ascii(b, 1, 3) === 'PNG' && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return inspectPng(b);
  if (b.length >= 12 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return inspectWebp(b);
  return NOT_IMAGE;
}
