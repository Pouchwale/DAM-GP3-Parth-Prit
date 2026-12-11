/**
 * Finds a document page in a small RGBA image (about 200 px wide). Pure TypeScript with no React
 * Native imports, so it runs on the phone and in Node tests alike.
 *
 * Two candidate masks, each blurred first so printed text does not split the page apart:
 *  A. brightness: paper is lighter than the desk (Otsu threshold on grey);
 *  B. difference from the background: colour distance from the median colour of the image border,
 *     for a white page on a light table, a coloured page, or uneven light.
 * In each mask the region at the centre is grown; its four extreme points are the corners. A
 * candidate counts only if the region fills its quadrilateral well (it is page-shaped) and covers a
 * sensible part of the photo. The best-filling candidate wins.
 */

export interface Point {
  x: number;
  y: number;
}

/** Corners as fractions of the image: top-left, top-right, bottom-right, bottom-left. */
export type Quad = [Point, Point, Point, Point];

export interface PageFind {
  corners: Quad;
  found: boolean;
}

export const DEFAULT_QUAD: Quad = [
  { x: 0.08, y: 0.08 },
  { x: 0.92, y: 0.08 },
  { x: 0.92, y: 0.92 },
  { x: 0.08, y: 0.92 },
];

/** Blur radius in pixels of the small image: wider than a text line, much smaller than the page. */
const BLUR = 4;
const MIN_AREA = 0.12;
const MAX_AREA = 0.97;
/** Share of the quadrilateral the region must cover to look like a page. */
const MIN_FILL = 0.86;
/** Score a four-line page needs before it is trusted over the region method. */
const LINE_SCORE = 0.5;

export function otsu(values: Uint8Array): number {
  const hist = new Array<number>(256).fill(0);
  for (const v of values) hist[v]!++;
  const total = values.length;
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

/** Separable box blur with radius r. */
export function boxBlur(src: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const tmp = new Uint8Array(src.length);
  const out = new Uint8Array(src.length);
  for (let y = 0; y < h; y++) {
    let acc = 0;
    let n = 0;
    for (let x = -r; x < w; x++) {
      if (x + r < w) {
        acc += src[y * w + x + r]!;
        n++;
      }
      if (x - r - 1 >= 0) {
        acc -= src[y * w + x - r - 1]!;
        n--;
      }
      if (x >= 0) tmp[y * w + x] = acc / n;
    }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0;
    let n = 0;
    for (let y = -r; y < h; y++) {
      if (y + r < h) {
        acc += tmp[(y + r) * w + x]!;
        n++;
      }
      if (y - r - 1 >= 0) {
        acc -= tmp[(y - r - 1) * w + x]!;
        n--;
      }
      if (y >= 0) out[y * w + x] = acc / n;
    }
  }
  return out;
}

/** Number of pixels in the 4-connected region of `mask` that holds `start`, and its extreme points. */
function grow(mask: Uint8Array, w: number, h: number, start: number) {
  const seen = new Uint8Array(mask.length);
  const stack = new Int32Array(mask.length);
  let top = 0;
  stack[top++] = start;
  seen[start] = 1;
  let count = 0;
  let tl = start;
  let tr = start;
  let br = start;
  let bl = start;
  let sTl = Infinity;
  let sBr = -Infinity;
  let dTr = -Infinity;
  let dBl = Infinity;
  while (top > 0) {
    const p = stack[--top]!;
    count++;
    const x = p % w;
    const y = (p - x) / w;
    const s = x + y;
    const d = x - y;
    if (s < sTl) {
      sTl = s;
      tl = p;
    }
    if (s > sBr) {
      sBr = s;
      br = p;
    }
    if (d > dTr) {
      dTr = d;
      tr = p;
    }
    if (d < dBl) {
      dBl = d;
      bl = p;
    }
    if (x > 0 && mask[p - 1] && !seen[p - 1]) {
      seen[p - 1] = 1;
      stack[top++] = p - 1;
    }
    if (x < w - 1 && mask[p + 1] && !seen[p + 1]) {
      seen[p + 1] = 1;
      stack[top++] = p + 1;
    }
    if (y > 0 && mask[p - w] && !seen[p - w]) {
      seen[p - w] = 1;
      stack[top++] = p - w;
    }
    if (y < h - 1 && mask[p + w] && !seen[p + w]) {
      seen[p + w] = 1;
      stack[top++] = p + w;
    }
  }
  return { count, corners: [tl, tr, br, bl].map((p) => ({ x: p % w, y: Math.floor(p / w) })) };
}

function polygonArea(q: Point[]): number {
  let a = 0;
  for (let i = 0; i < q.length; i++) {
    const p = q[i]!;
    const n = q[(i + 1) % q.length]!;
    a += p.x * n.y - n.x * p.y;
  }
  return Math.abs(a) / 2;
}

/** True when the four points turn the same way at every corner (a convex quadrilateral). */
function convex(q: Point[]): boolean {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i]!;
    const b = q[(i + 1) % 4]!;
    const c = q[(i + 2) % 4]!;
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (cross === 0) return false;
    const s = Math.sign(cross);
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return true;
}

/** Region above threshold `t` grown from the strongest pixel near the centre, scored as a page. */
function candidate(values: Uint8Array, w: number, h: number, t: number) {
  const mask = new Uint8Array(values.length);
  for (let i = 0; i < values.length; i++) mask[i] = values[i]! > t ? 1 : 0;

  let start = -1;
  let best = -1;
  for (let y = Math.floor(h * 0.3); y < h * 0.7; y++) {
    for (let x = Math.floor(w * 0.3); x < w * 0.7; x++) {
      const i = y * w + x;
      if (mask[i] && values[i]! > best) {
        best = values[i]!;
        start = i;
      }
    }
  }
  if (start < 0) return null;
  const { count, corners } = grow(mask, w, h, start);

  // The blur pulls the edges in by about its radius; push each corner back out from the centre.
  const cx = corners.reduce((a, c) => a + c.x, 0) / 4;
  const cy = corners.reduce((a, c) => a + c.y, 0) / 4;
  const pushed = corners.map((c) => {
    const len = Math.hypot(c.x - cx, c.y - cy) || 1;
    return { x: c.x + ((c.x - cx) / len) * BLUR, y: c.y + ((c.y - cy) / len) * BLUR };
  });
  const quadPx = polygonArea(corners);
  // A page region fills its own quadrilateral; one that leaked into the desk or a stack does not.
  const fill = quadPx > 0 ? Math.min(1, count / quadPx) : 0;
  const area = polygonArea(pushed) / (w * h);
  if (!convex(corners) || area < MIN_AREA || area > MAX_AREA || fill < MIN_FILL) return null;
  const quad = pushed.map((c) => ({
    x: Math.min(1, Math.max(0, c.x / (w - 1))),
    y: Math.min(1, Math.max(0, c.y / (h - 1))),
  })) as Quad;
  return { quad, fill, area, score: fill * 2 + area * 0.5 };
}

/** Tries thresholds from Otsu's upwards (and a little below) and keeps the most page-like region. */
function bestOf(values: Uint8Array, w: number, h: number, minContrast: number) {
  const t0 = otsu(values);
  let hiSum = 0;
  let hiN = 0;
  let loSum = 0;
  let loN = 0;
  let max = 0;
  for (const v of values) {
    if (v > max) max = v;
    if (v > t0) {
      hiSum += v;
      hiN++;
    } else {
      loSum += v;
      loN++;
    }
  }
  if (!hiN || !loN || hiSum / hiN - loSum / loN < minContrast) return null;
  let winner: ReturnType<typeof candidate> = null;
  const step = Math.max(3, Math.round((max - t0) / 10));
  for (let t = t0 - step; t < max - step; t += step) {
    const c = candidate(values, w, h, t);
    if (c && (!winner || c.score > winner.score)) winner = c;
  }
  return winner;
}

// ---------- edges and straight lines (main method) ----------

interface Line {
  /** Normal angle in radians and distance from the origin: x·cosθ + y·sinθ = r. */
  theta: number;
  r: number;
  votes: number;
}

const THETA_STEP = (2 * Math.PI) / 180; // 2°
const THETA_BINS = 90; // 0°..178°
const SPREAD = 4; // votes go to the gradient angle ± 4 bins (± 8°)

/** Sobel on a lightly blurred grey image: edge strength and unit direction of every pixel. */
function gradients(gray: Uint8Array, w: number, h: number) {
  const g = boxBlur(gray, w, h, 1);
  const mag = new Float32Array(w * h);
  const ux = new Float32Array(w * h);
  const uy = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const gx = g[i - w + 1]! + 2 * g[i + 1]! + g[i + w + 1]! - g[i - w - 1]! - 2 * g[i - 1]! - g[i + w - 1]!;
      const gy = g[i + w - 1]! + 2 * g[i + w]! + g[i + w + 1]! - g[i - w - 1]! - 2 * g[i - w]! - g[i - w + 1]!;
      const m = Math.sqrt(gx * gx + gy * gy);
      mag[i] = m;
      if (m > 0) {
        ux[i] = gx / m;
        uy[i] = gy / m;
      }
    }
  }
  return { mag, ux, uy };
}

/** Value below which `share` of the numbers fall. */
function percentile(values: Float32Array, share: number): number {
  const hist = new Uint32Array(1024);
  let max = 0;
  for (const v of values) if (v > max) max = v;
  if (max === 0) return 0;
  for (const v of values) hist[Math.min(1023, Math.floor((v / max) * 1023))]!++;
  let acc = 0;
  const target = values.length * share;
  for (let b = 0; b < 1024; b++) {
    acc += hist[b]!;
    if (acc >= target) return (b / 1023) * max;
  }
  return max;
}

function houghLines(edge: Uint8Array, ux: Float32Array, uy: Float32Array, w: number, h: number): Line[] {
  const diag = Math.ceil(Math.hypot(w, h));
  const rBins = diag * 2 + 1;
  const acc = new Uint16Array(THETA_BINS * rBins);
  const cos = new Float32Array(THETA_BINS);
  const sin = new Float32Array(THETA_BINS);
  for (let t = 0; t < THETA_BINS; t++) {
    cos[t] = Math.cos(t * THETA_STEP);
    sin[t] = Math.sin(t * THETA_STEP);
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!edge[i]) continue;
      let a = Math.atan2(uy[i]!, ux[i]!);
      if (a < 0) a += Math.PI; // a line's normal and its opposite are the same line
      const centre = Math.round(a / THETA_STEP) % THETA_BINS;
      for (let k = -SPREAD; k <= SPREAD; k++) {
        let t = centre + k;
        if (t < 0) t += THETA_BINS;
        else if (t >= THETA_BINS) t -= THETA_BINS;
        const r = Math.round(x * cos[t]! + y * sin[t]!) + diag;
        acc[t * rBins + r]!++;
      }
    }
  }
  // Cells above the vote floor that beat their row neighbours, strongest first; then keep a line
  // only if no stronger kept line is close to it, so one edge gives one line.
  const minVotes = Math.min(w, h) * 0.2;
  const peaks: number[] = [];
  for (let i = 0; i < acc.length; i++) {
    const v = acc[i]!;
    if (v < minVotes) continue;
    const r = i % rBins;
    if ((r > 0 && acc[i - 1]! > v) || (r < rBins - 1 && acc[i + 1]! >= v)) continue;
    peaks.push(i);
  }
  peaks.sort((a, b) => acc[b]! - acc[a]!);
  const lines: Line[] = [];
  const kept: { t: number; r: number }[] = [];
  for (const i of peaks) {
    const t = Math.floor(i / rBins);
    const r = (i % rBins) - diag;
    const near = kept.some((k) => {
      let dt = Math.abs(k.t - t);
      let rr = r;
      if (dt > THETA_BINS / 2) {
        dt = THETA_BINS - dt; // across 180°, r changes sign
        rr = -r;
      }
      return dt <= 5 && Math.abs(k.r - rr) <= 8;
    });
    if (near) continue;
    kept.push({ t, r });
    lines.push({ theta: t * THETA_STEP, r, votes: acc[i]! });
    if (lines.length >= 40) break;
  }
  return lines;
}

function intersect(a: Line, b: Line): Point | null {
  const ca = Math.cos(a.theta);
  const sa = Math.sin(a.theta);
  const cb = Math.cos(b.theta);
  const sb = Math.sin(b.theta);
  const det = ca * sb - sa * cb;
  if (Math.abs(det) < 1e-6) return null;
  return { x: (a.r * sb - b.r * sa) / det, y: (ca * b.r - cb * a.r) / det };
}

/** Share of points along a→b that sit on an edge running the same way. */
function support(a: Point, b: Point, edge: Uint8Array, ux: Float32Array, uy: Float32Array, w: number, h: number): number {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len < 1) return 0;
  const nx = -(b.y - a.y) / len;
  const ny = (b.x - a.x) / len;
  const steps = Math.ceil(len / 2); // every 2 px
  let hits = 0;
  let inside = 0;
  for (let s = 0; s <= steps; s++) {
    const px = a.x + ((b.x - a.x) * s) / steps;
    const py = a.y + ((b.y - a.y) * s) / steps;
    if (px < 1 || py < 1 || px >= w - 1 || py >= h - 1) continue;
    inside++;
    for (let o = -2; o <= 2; o++) {
      const x = Math.round(px + nx * o);
      const y = Math.round(py + ny * o);
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const i = y * w + x;
      if (edge[i] && Math.abs(ux[i]! * nx + uy[i]! * ny) > 0.9) {
        hits++;
        break;
      }
    }
  }
  // A side running off the photo counts as unsupported for that part.
  return inside ? hits / (steps + 1) : 0;
}

function findByLines(gray: Uint8Array, w: number, h: number): { quad: Quad; score: number } | null {
  const { mag, ux, uy } = gradients(gray, w, h);
  // Low enough that a soft page edge counts even when table lines inside the page are much stronger.
  const cut = Math.max(20, percentile(mag, 0.9) * 0.45);
  const edge = new Uint8Array(w * h);
  for (let i = 0; i < edge.length; i++) edge[i] = mag[i]! > cut ? 1 : 0;
  const lines = houghLines(edge, ux, uy, w, h);

  const top: Line[] = [];
  const bottom: Line[] = [];
  const left: Line[] = [];
  const right: Line[] = [];
  const deg = (t: number) => (t * 180) / Math.PI;
  for (const l of lines) {
    const d = deg(l.theta);
    if (d > 50 && d < 130) {
      const y = (l.r - (w / 2) * Math.cos(l.theta)) / Math.sin(l.theta);
      (y < h * 0.5 ? top : bottom).push(l);
    } else if (d < 40 || d > 140) {
      const x = (l.r - (h / 2) * Math.sin(l.theta)) / Math.cos(l.theta);
      (x < w * 0.5 ? left : right).push(l);
    }
  }

  // Per side: the strongest lines and the outermost ones (a page edge is outside any table border).
  const pick = (list: Line[], outer: (l: Line) => number) => {
    const strong = [...list].sort((a, b) => b.votes - a.votes).slice(0, 5);
    const far = [...list].sort((a, b) => outer(b) - outer(a)).slice(0, 3);
    return [...new Set([...strong, ...far])];
  };
  const yAt = (l: Line) => (l.r - (w / 2) * Math.cos(l.theta)) / Math.sin(l.theta);
  const xAt = (l: Line) => (l.r - (h / 2) * Math.sin(l.theta)) / Math.cos(l.theta);
  const tops = pick(top, (l) => -yAt(l));
  const bottoms = pick(bottom, yAt);
  const lefts = pick(left, (l) => -xAt(l));
  const rights = pick(right, xAt);

  // A side depends on its own line and the two it meets, so its support is worked out once.
  const cache = new Map<string, number>();
  const sideSupport = (key: string, a: Point, b: Point) => {
    let v = cache.get(key);
    if (v === undefined) {
      v = support(a, b, edge, ux, uy, w, h);
      cache.set(key, v);
    }
    return v;
  };
  const id = new Map<Line, number>(lines.map((l, n) => [l, n]));

  let best: { quad: Quad; score: number } | null = null;
  const mx = w * 0.04;
  const my = h * 0.04;
  for (const T of tops) {
    for (const B of bottoms) {
      for (const L of lefts) {
        for (const R of rights) {
          const c = [intersect(T, L), intersect(T, R), intersect(B, R), intersect(B, L)];
          if (c.some((p) => !p || p.x < -mx || p.y < -my || p.x > w - 1 + mx || p.y > h - 1 + my)) continue;
          const q = c as Point[];
          if (!convex(q)) continue;
          const area = polygonArea(q) / (w * h);
          if (area < MIN_AREA || area > 0.99) continue;
          const [t, b, l, r] = [id.get(T), id.get(B), id.get(L), id.get(R)];
          const keys = [`t${t}.${l}.${r}`, `r${r}.${t}.${b}`, `b${b}.${l}.${r}`, `l${l}.${t}.${b}`];
          const sides: number[] = [];
          for (let k = 0; k < 4; k++) {
            const sup = sideSupport(keys[k]!, q[k]!, q[(k + 1) % 4]!);
            if (sup < 0.25) break;
            sides.push(sup);
          }
          if (sides.length < 4) continue;
          const weakest = Math.min(...sides);
          const mean = sides.reduce((a, b) => a + b, 0) / 4;
          // Strong, complete sides first; then the bigger shape, so a table border inside the page loses.
          const score = mean * 0.6 + weakest * 0.2 + Math.min(1, area / 0.6) * 0.2;
          if (!best || score > best.score) {
            best = {
              quad: q.map((p) => ({ x: Math.min(1, Math.max(0, p.x / (w - 1))), y: Math.min(1, Math.max(0, p.y / (h - 1))) })) as Quad,
              score,
            };
          }
        }
      }
    }
  }
  return best;
}

export function findPage(rgba: Uint8Array, w: number, h: number): PageFind {
  const n = w * h;
  const gray = new Uint8Array(n);
  for (let i = 0, p = 0; i < n; i++, p += 4) gray[i] = (rgba[p]! * 299 + rgba[p + 1]! * 587 + rgba[p + 2]! * 114) / 1000;

  // Background colour: median of each channel along a thin band at the image border.
  const band = Math.max(2, Math.round(Math.min(w, h) * 0.03));
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x >= band && x < w - band && y >= band && y < h - band) continue;
      const p = (y * w + x) * 4;
      rs.push(rgba[p]!);
      gs.push(rgba[p + 1]!);
      bs.push(rgba[p + 2]!);
    }
  }
  const median = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1] ?? 0;
  const br = median(rs);
  const bg = median(gs);
  const bb = median(bs);
  const diff = new Uint8Array(n);
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const d = (Math.abs(rgba[p]! - br) + Math.abs(rgba[p + 1]! - bg) + Math.abs(rgba[p + 2]! - bb)) / 1.5;
    diff[i] = d > 255 ? 255 : d;
  }

  const lined = findByLines(gray, w, h);
  if (lined && lined.score >= LINE_SCORE) return { corners: lined.quad, found: true };

  // No clear four edges: fall back to the paper region (bright, or unlike the background).
  const results = [
    bestOf(boxBlur(gray, w, h, BLUR), w, h, 25),
    bestOf(boxBlur(diff, w, h, BLUR), w, h, 18),
  ].filter((r): r is NonNullable<typeof r> => r !== null);
  if (!results.length) return { corners: DEFAULT_QUAD, found: false };
  results.sort((a, b) => b.score - a.score);
  return { corners: results[0]!.quad, found: true };
}

/** Largest move of any corner between two finds, as a fraction of the image. */
export function quadDistance(a: Quad, b: Quad): number {
  let m = 0;
  for (let i = 0; i < 4; i++) m = Math.max(m, Math.hypot(a[i]!.x - b[i]!.x, a[i]!.y - b[i]!.y));
  return m;
}
