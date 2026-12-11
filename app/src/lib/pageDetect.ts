/**
 * Page finding and flattening on the phone, for builds without the ML Kit scanner (Expo Go, iPhone
 * in development). Pure JavaScript (jpeg-js), so it needs no native module and works offline.
 *
 * detectPage: a small copy of the photo, Otsu threshold, the bright region around the centre
 * (paper is lighter than the desk), and its four extreme points as the corners.
 * warpPage: perspective transform of the chosen corners to a flat rectangle.
 *
 * The server still runs its own edge detection and deskew (SPEC "Image prep"); this gives the person
 * a straight page to check and lets them fix the corners by hand.
 */
import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as jpeg from 'jpeg-js';

export interface Point {
  x: number;
  y: number;
}

/** Corners as fractions of the image: top-left, top-right, bottom-right, bottom-left. */
export type Quad = [Point, Point, Point, Point];

export interface Detection {
  /** The photo as rendered upright, which the corners refer to. */
  uri: string;
  width: number;
  height: number;
  corners: Quad;
  /** False when no page stood out; the corners are then a default inset rectangle. */
  found: boolean;
}

const DETECT_WIDTH = 240;
/** Blur radius on the 240 px copy: wider than a text line, much smaller than the page. */
const BLUR_RADIUS = 4;
/** Longest side of the flattened page; enough for the reader, quick enough on a phone. */
const OUTPUT_LONG_SIDE = 2000;

const DEFAULT_QUAD: Quad = [
  { x: 0.08, y: 0.08 },
  { x: 0.92, y: 0.08 },
  { x: 0.92, y: 0.92 },
  { x: 0.08, y: 0.92 },
];

// ---------- base64 ----------

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_INDEX = new Uint8Array(128);
for (let i = 0; i < B64.length; i++) B64_INDEX[B64.charCodeAt(i)] = i;

export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = B64_INDEX[clean.charCodeAt(i)]!;
    const b = B64_INDEX[clean.charCodeAt(i + 1)]!;
    const c = i + 2 < clean.length ? B64_INDEX[clean.charCodeAt(i + 2)]! : 0;
    const d = i + 3 < clean.length ? B64_INDEX[clean.charCodeAt(i + 3)]! : 0;
    const n = (a << 18) | (b << 12) | (c << 6) | d;
    if (o < out.length) out[o++] = (n >> 16) & 255;
    if (i + 2 < clean.length && o < out.length) out[o++] = (n >> 8) & 255;
    if (i + 3 < clean.length && o < out.length) out[o++] = n & 255;
  }
  return out.subarray(0, o);
}

async function renderJpeg(uri: string, width?: number) {
  const ctx = ImageManipulator.manipulate(uri);
  const ref = await (width ? ctx.resize({ width }) : ctx).renderAsync();
  const saved = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.95, base64: true });
  if (!saved.base64) throw new Error('Could not read the photo.');
  const img = jpeg.decode(base64ToBytes(saved.base64), { useTArray: true, formatAsRGBA: true });
  return { uri: saved.uri, width: img.width, height: img.height, data: img.data };
}

// ---------- detection ----------

function otsu(gray: Uint8Array): number {
  const hist = new Array<number>(256).fill(0);
  for (const v of gray) hist[v]!++;
  const total = gray.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i]!;
  let sumB = 0;
  let wB = 0;
  let best = 0;
  let threshold = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t]!;
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t]!;
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) {
      best = between;
      threshold = t;
    }
  }
  return threshold;
}

/** Box blur (separable, radius r) so printed text and table lines do not split the page apart. */
function boxBlur(src: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const tmp = new Uint8Array(src.length);
  const out = new Uint8Array(src.length);
  for (let y = 0; y < h; y++) {
    let acc = 0;
    let n = 0;
    for (let x = -r; x < w; x++) {
      if (x + r < w) { acc += src[y * w + x + r]!; n++; }
      if (x - r - 1 >= 0) { acc -= src[y * w + x - r - 1]!; n--; }
      if (x >= 0) tmp[y * w + x] = acc / n;
    }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0;
    let n = 0;
    for (let y = -r; y < h; y++) {
      if (y + r < h) { acc += tmp[(y + r) * w + x]!; n++; }
      if (y - r - 1 >= 0) { acc -= tmp[(y - r - 1) * w + x]!; n--; }
      if (y >= 0) out[y * w + x] = acc / n;
    }
  }
  return out;
}

/** Pixels of the bright region that holds `start`, by flood fill. */
function region(mask: Uint8Array, w: number, h: number, start: number): Int32Array {
  const seen = new Uint8Array(mask.length);
  const stack = [start];
  const out: number[] = [];
  seen[start] = 1;
  while (stack.length) {
    const p = stack.pop()!;
    out.push(p);
    const x = p % w;
    const y = (p - x) / w;
    const next = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1];
    for (const n of next) {
      if (n >= 0 && !seen[n] && mask[n]) {
        seen[n] = 1;
        stack.push(n);
      }
    }
  }
  return Int32Array.from(out);
}

function quadArea(q: Quad): number {
  let a = 0;
  for (let i = 0; i < 4; i++) {
    const p = q[i]!;
    const n = q[(i + 1) % 4]!;
    a += p.x * n.y - n.x * p.y;
  }
  return Math.abs(a) / 2;
}

export async function detectPage(photoUri: string): Promise<Detection> {
  // Upright full photo (EXIF applied), which the corners and the later warp refer to.
  const full = await ImageManipulator.manipulate(photoUri).renderAsync();
  const saved = await full.saveAsync({ format: SaveFormat.JPEG, compress: 0.95 });
  const base = { uri: saved.uri, width: saved.width, height: saved.height };

  try {
    const small = await renderJpeg(saved.uri, DETECT_WIDTH);
    const { width: w, height: h, data } = small;
    const gray = new Uint8Array(w * h);
    for (let i = 0, p = 0; i < gray.length; i++, p += 4) gray[i] = (data[p]! * 299 + data[p + 1]! * 587 + data[p + 2]! * 114) / 1000;
    const blurred = boxBlur(gray, w, h, BLUR_RADIUS);
    gray.set(blurred);
    const t = otsu(gray);
    const mask = new Uint8Array(gray.length);
    for (let i = 0; i < gray.length; i++) mask[i] = gray[i]! > t ? 1 : 0;

    // Start from the brightest pixel near the centre, where the page should be.
    let start = -1;
    let bestValue = -1;
    for (let y = Math.floor(h * 0.35); y < h * 0.65; y++) {
      for (let x = Math.floor(w * 0.35); x < w * 0.65; x++) {
        const i = y * w + x;
        if (mask[i] && gray[i]! > bestValue) {
          bestValue = gray[i]!;
          start = i;
        }
      }
    }
    if (start < 0) return { ...base, corners: DEFAULT_QUAD, found: false };

    const pixels = region(mask, w, h, start);
    let tl = start;
    let tr = start;
    let br = start;
    let bl = start;
    const sumOf = (p: number) => (p % w) + Math.floor(p / w);
    const diffOf = (p: number) => (p % w) - Math.floor(p / w);
    for (const p of pixels) {
      if (sumOf(p) < sumOf(tl)) tl = p;
      if (sumOf(p) > sumOf(br)) br = p;
      if (diffOf(p) > diffOf(tr)) tr = p;
      if (diffOf(p) < diffOf(bl)) bl = p;
    }
    // The blur pulls the edges in by about its radius; push each corner back out from the centre.
    const raw = [tl, tr, br, bl].map((p) => ({ x: p % w, y: Math.floor(p / w) }));
    const cx = raw.reduce((a, c) => a + c.x, 0) / 4;
    const cy = raw.reduce((a, c) => a + c.y, 0) / 4;
    const pt = (c: Point): Point => {
      const len = Math.hypot(c.x - cx, c.y - cy) || 1;
      const x = c.x + ((c.x - cx) / len) * BLUR_RADIUS;
      const y = c.y + ((c.y - cy) / len) * BLUR_RADIUS;
      return { x: Math.min(1, Math.max(0, x / (w - 1))), y: Math.min(1, Math.max(0, y / (h - 1))) };
    };
    const corners = raw.map(pt) as Quad;
    const area = quadArea(corners);
    // A page fills a fair part of the photo but not every pixel (then nothing stood out).
    if (area < 0.15 || area > 0.97) return { ...base, corners: DEFAULT_QUAD, found: false };
    return { ...base, corners, found: true };
  } catch {
    return { ...base, corners: DEFAULT_QUAD, found: false };
  }
}

// ---------- flattening ----------

/** Homography mapping the unit square corners (0,0) (1,0) (1,1) (0,1) onto quad q. */
function squareToQuad(q: Quad): number[] {
  const [p0, p1, p2, p3] = q;
  const dx1 = p1.x - p2.x;
  const dx2 = p3.x - p2.x;
  const dy1 = p1.y - p2.y;
  const dy2 = p3.y - p2.y;
  const sx = p0.x - p1.x + p2.x - p3.x;
  const sy = p0.y - p1.y + p2.y - p3.y;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = den === 0 ? 0 : (sx * dy2 - dx2 * sy) / den;
  const hh = den === 0 ? 0 : (dx1 * sy - sx * dy1) / den;
  return [
    p1.x - p0.x + g * p1.x, p3.x - p0.x + hh * p3.x, p0.x,
    p1.y - p0.y + g * p1.y, p3.y - p0.y + hh * p3.y, p0.y,
    g, hh, 1,
  ];
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Flattens the quad of `detection` to a rectangle and saves it as a JPEG; resolves to its uri. */
export async function warpPage(detection: Detection, corners: Quad): Promise<string> {
  const scale = Math.min(1, OUTPUT_LONG_SIDE / Math.max(detection.width, detection.height));
  const src = await renderJpeg(detection.uri, Math.round(detection.width * scale));
  const sw = src.width;
  const sh = src.height;
  const q = corners.map((c) => ({ x: c.x * (sw - 1), y: c.y * (sh - 1) })) as Quad;

  let outW = Math.round(Math.max(dist(q[0], q[1]), dist(q[3], q[2])));
  let outH = Math.round(Math.max(dist(q[0], q[3]), dist(q[1], q[2])));
  const fit = Math.min(1, OUTPUT_LONG_SIDE / Math.max(outW, outH));
  outW = Math.max(1, Math.round(outW * fit));
  outH = Math.max(1, Math.round(outH * fit));

  const m = squareToQuad(q);
  const out = new Uint8Array(outW * outH * 4);
  const s = src.data;
  for (let y = 0; y < outH; y++) {
    const v = outH > 1 ? y / (outH - 1) : 0;
    for (let x = 0; x < outW; x++) {
      const u = outW > 1 ? x / (outW - 1) : 0;
      const z = m[6]! * u + m[7]! * v + m[8]!;
      const fx = (m[0]! * u + m[1]! * v + m[2]!) / z;
      const fy = (m[3]! * u + m[4]! * v + m[5]!) / z;
      const x0 = Math.min(sw - 2, Math.max(0, Math.floor(fx)));
      const y0 = Math.min(sh - 2, Math.max(0, Math.floor(fy)));
      const ax = Math.min(1, Math.max(0, fx - x0));
      const ay = Math.min(1, Math.max(0, fy - y0));
      const i00 = (y0 * sw + x0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + sw * 4;
      const i11 = i01 + 4;
      const o = (y * outW + x) * 4;
      for (let c = 0; c < 3; c++) {
        const top = s[i00 + c]! + (s[i10 + c]! - s[i00 + c]!) * ax;
        const bottom = s[i01 + c]! + (s[i11 + c]! - s[i01 + c]!) * ax;
        out[o + c] = top + (bottom - top) * ay;
      }
      out[o + 3] = 255;
    }
  }

  // Saved as an uncompressed BMP; preparePage turns it into the JPEG that is uploaded, natively.
  // (jpeg-js's encoder needs Node's Buffer, which the phone does not have.)
  const file = new File(Paths.cache, `page-${Date.now()}.bmp`);
  await file.write(encodeBmp(out, outW, outH));
  return file.uri;
}

/** 24-bit BMP (bottom-up rows, BGR, rows padded to 4 bytes) from RGBA pixels. */
function encodeBmp(rgba: Uint8Array, w: number, h: number): Uint8Array {
  const rowSize = Math.ceil((w * 3) / 4) * 4;
  const dataSize = rowSize * h;
  const bytes = new Uint8Array(54 + dataSize);
  const view = new DataView(bytes.buffer);
  bytes[0] = 0x42; // B
  bytes[1] = 0x4d; // M
  view.setUint32(2, bytes.length, true);
  view.setUint32(10, 54, true);
  view.setUint32(14, 40, true);
  view.setInt32(18, w, true);
  view.setInt32(22, h, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  view.setUint32(34, dataSize, true);
  view.setInt32(38, 2835, true); // 72 DPI
  view.setInt32(42, 2835, true);
  for (let y = 0; y < h; y++) {
    const row = 54 + (h - 1 - y) * rowSize;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const o = row + x * 3;
      bytes[o] = rgba[i + 2]!;
      bytes[o + 1] = rgba[i + 1]!;
      bytes[o + 2] = rgba[i]!;
    }
  }
  return bytes;
}
