/**
 * Page finding and flattening on the phone, for builds without the ML Kit scanner (Expo Go, iPhone
 * in development). Pure JavaScript (jpeg-js), so it needs no native module and works offline.
 *
 * detectPage / findInFrame: a small copy of the photo goes to lib/pageFind (edges and straight
 * lines, with the paper region as a fallback).
 * warpPage: perspective transform of the chosen corners to a flat rectangle.
 *
 * The server still runs its own edge detection and deskew (SPEC "Image prep"); this gives the person
 * a straight page to check and lets them fix the corners by hand.
 */
import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as jpeg from 'jpeg-js';
import { DEFAULT_QUAD, findPage, type PageFind, type Point, type Quad } from './pageFind';

export type { PageFind, Point, Quad } from './pageFind';

export interface Detection {
  /** The photo as rendered upright, which the corners refer to. */
  uri: string;
  width: number;
  height: number;
  corners: Quad;
  /** False when no page stood out; the corners are then a default inset rectangle. */
  found: boolean;
}

/** Width of the copy the page is looked for in; edges and lines need little detail. */
const DETECT_WIDTH = 200;
/** Smaller still for the live outline, which runs every second or so. */
const LIVE_WIDTH = 160;
/** Longest side of the flattened page; enough for the reader, quick enough on a phone. */
const OUTPUT_LONG_SIDE = 2000;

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

async function renderJpeg(uri: string, width?: number, compress = 0.95) {
  const ctx = ImageManipulator.manipulate(uri);
  const ref = await (width ? ctx.resize({ width }) : ctx).renderAsync();
  const saved = await ref.saveAsync({ format: SaveFormat.JPEG, compress, base64: true });
  if (!saved.base64) throw new Error('Could not read the photo.');
  const img = jpeg.decode(base64ToBytes(saved.base64), { useTArray: true, formatAsRGBA: true });
  return { uri: saved.uri, width: img.width, height: img.height, data: img.data };
}

// ---------- detection ----------

/** Finds the page in a photo; the full-size upright copy it saves is what warpPage flattens. */
export async function detectPage(photoUri: string): Promise<Detection> {
  // Upright full photo (EXIF applied), which the corners and the later warp refer to.
  const full = await ImageManipulator.manipulate(photoUri).renderAsync();
  const saved = await full.saveAsync({ format: SaveFormat.JPEG, compress: 0.95 });
  const base = { uri: saved.uri, width: saved.width, height: saved.height };
  try {
    const small = await renderJpeg(saved.uri, DETECT_WIDTH);
    return { ...base, ...findPage(small.data, small.width, small.height) };
  } catch {
    return { ...base, corners: DEFAULT_QUAD, found: false };
  }
}

/** Quick look at a low-quality preview photo, for the live outline and auto capture. */
export async function findInFrame(photoUri: string): Promise<PageFind & { aspect: number }> {
  const small = await renderJpeg(photoUri, LIVE_WIDTH, 0.7);
  return { ...findPage(small.data, small.width, small.height), aspect: small.width / small.height };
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
