// MRMS (Multi-Radar Multi-Sensor) products from NOAA's public bucket (noaa-mrms-pds on AWS).
// Used for the hail size layer: MESH (Maximum Estimated Size of Hail), max over the last 60 minutes.
// GRIB2 files are PNG-packed (template 5.41), so decoding is: find the sections, inflate the PNG, scale.
import { gunzipSync, inflateSync } from 'node:zlib';
import { png } from './nexrad3.mjs';

const BUCKET = 'https://noaa-mrms-pds.s3.amazonaws.com';
const pad = (x) => String(x).padStart(2, '0');
const day = (d) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;

async function list(prefix) {
  const keys = []; let token = '';
  for (let i = 0; i < 3; i++) {
    const r = await fetch(`${BUCKET}/?list-type=2&prefix=${encodeURIComponent(prefix)}${token ? `&continuation-token=${encodeURIComponent(token)}` : ''}`, { signal: AbortSignal.timeout(10000) });
    if (!r.ok) break;
    const xml = await r.text();
    keys.push(...[...xml.matchAll(/<Key>([^<]+)<\/Key>/g)].map((m) => m[1]));
    const t = xml.match(/<NextContinuationToken>([^<]+)<\/NextContinuationToken>/);
    if (!t) break; token = t[1];
  }
  return keys;
}
/** Newest key for a product folder, e.g. 'MESH_Max_60min_00.50'. */
export async function latestKey(product, now = Date.now()) {
  for (const h of [0, 24]) {
    const keys = (await list(`CONUS/${product}/${day(new Date(now - h * 3600e3))}/`)).filter((k) => k.endsWith('.grib2.gz')).sort();
    if (keys.length) return keys[keys.length - 1];
  }
  return null;
}
export const keyTime = (k) => { const m = k.match(/_(\d{8})-(\d{6})\.grib2/); return m ? Date.UTC(+m[1].slice(0, 4), +m[1].slice(4, 6) - 1, +m[1].slice(6, 8), +m[2].slice(0, 2), +m[2].slice(2, 4), +m[2].slice(4, 6)) : 0; };
export async function fetchGrib(key) {
  const r = await fetch(`${BUCKET}/${key}`, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`MRMS ${r.status}`);
  const b = new Uint8Array(await r.arrayBuffer());
  return b[0] === 0x1f && b[1] === 0x8b ? new Uint8Array(gunzipSync(b)) : b;
}

// ---------- GRIB2 ----------
const sm16 = (v) => (v & 0x8000 ? -(v & 0x7fff) : v);            // sign and magnitude
const sm32 = (v) => (v & 0x80000000 ? -(v & 0x7fffffff) : v);
/** Decodes a single-field, lat/lon grid (template 3.0), PNG-packed (template 5.41) GRIB2 message. */
export function decodeGrib(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (String.fromCharCode(buf[0], buf[1], buf[2], buf[3]) !== 'GRIB' || buf[7] !== 2) throw new Error('Not GRIB2');
  let p = 16, grid, pack, data;
  while (p + 5 <= buf.length) {
    if (buf[p] === 0x37 && buf[p + 1] === 0x37 && buf[p + 2] === 0x37 && buf[p + 3] === 0x37) break; // '7777'
    const len = dv.getUint32(p), num = buf[p + 4];
    if (!len) break;
    const o = (oct) => p + oct - 1; // 1-based octet within the section
    if (num === 3) {
      const tpl = dv.getUint16(o(13));
      if (tpl !== 0) throw new Error(`Grid template ${tpl}`);
      grid = {
        ni: dv.getUint32(o(31)), nj: dv.getUint32(o(35)),
        la1: sm32(dv.getUint32(o(47))) / 1e6, lo1: sm32(dv.getUint32(o(51))) / 1e6,
        la2: sm32(dv.getUint32(o(56))) / 1e6, lo2: sm32(dv.getUint32(o(60))) / 1e6,
        di: dv.getUint32(o(64)) / 1e6, dj: dv.getUint32(o(68)) / 1e6, scan: buf[o(72)],
      };
    } else if (num === 5) {
      const tpl = dv.getUint16(o(10));
      if (tpl !== 41) throw new Error(`Packing template ${tpl}`);
      pack = { R: dv.getFloat32(o(12)), E: sm16(dv.getUint16(o(16))), D: sm16(dv.getUint16(o(18))), bits: buf[o(20)] };
    } else if (num === 7) {
      data = buf.subarray(p + 5, p + len);
    }
    p += len;
  }
  if (!grid || !pack || !data) throw new Error('Missing GRIB2 sections');
  const raw = decodePng(data);
  const n = grid.ni * grid.nj, vals = new Float32Array(n);
  const e2 = 2 ** pack.E, d10 = 10 ** pack.D;
  if (raw) for (let i = 0; i < n; i++) vals[i] = (pack.R + raw[i] * e2) / d10;
  else vals.fill(pack.R / d10); // constant field (bits = 0)
  return { ...grid, vals };
}

/** Minimal PNG decoder for GRIB2 packing: grayscale 8/16-bit or RGB/RGBA 8-bit, no interlace. Returns integer samples. */
function decodePng(b) {
  if (!b.length) return null;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let p = 8, W = 0, H = 0, depth = 8, ctype = 0; const idat = [];
  while (p < b.length) {
    const len = dv.getUint32(p), type = String.fromCharCode(b[p + 4], b[p + 5], b[p + 6], b[p + 7]);
    const d = b.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { W = dv.getUint32(p + 8); H = dv.getUint32(p + 12); depth = b[p + 16]; ctype = b[p + 17]; }
    else if (type === 'IDAT') idat.push(d);
    else if (type === 'IEND') break;
    p += 12 + len;
  }
  const ch = ctype === 2 ? 3 : ctype === 6 ? 4 : ctype === 4 ? 2 : 1;
  const bpp = Math.max(1, (depth * ch) >> 3), stride = (W * depth * ch + 7) >> 3;
  const z = new Uint8Array(inflateSync(Buffer.concat(idat.map((x) => Buffer.from(x)))));
  const cur = new Uint8Array(stride), prev = new Uint8Array(stride);
  const out = new Uint32Array(W * H);
  for (let y = 0; y < H; y++) {
    const f = z[y * (stride + 1)], row = z.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? cur[x - bpp] : 0, up = prev[x], c = x >= bpp ? prev[x - bpp] : 0;
      let v = row[x];
      if (f === 1) v += a; else if (f === 2) v += up; else if (f === 3) v += (a + up) >> 1;
      else if (f === 4) { const pp = a + up - c, pa = Math.abs(pp - a), pb = Math.abs(pp - up), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? up : c; }
      cur[x] = v & 255;
    }
    const o = y * W;
    if (depth === 16 && ch === 1) for (let x = 0; x < W; x++) out[o + x] = (cur[2 * x] << 8) | cur[2 * x + 1];
    else if (depth === 8 && ch === 1) for (let x = 0; x < W; x++) out[o + x] = cur[x];
    else if (depth === 8 && ch === 3) for (let x = 0; x < W; x++) out[o + x] = (cur[3 * x] << 16) | (cur[3 * x + 1] << 8) | cur[3 * x + 2];
    else if (depth === 8 && ch === 4) for (let x = 0; x < W; x++) out[o + x] = ((cur[4 * x] << 24) | (cur[4 * x + 1] << 16) | (cur[4 * x + 2] << 8) | cur[4 * x + 3]) >>> 0;
    else if (depth < 8 && ch === 1) { const per = 8 / depth, mask = (1 << depth) - 1; for (let x = 0; x < W; x++) out[o + x] = (cur[(x / per) | 0] >> ((per - 1 - (x % per)) * depth)) & mask; }
    else throw new Error(`PNG ${depth}-bit type ${ctype}`);
    prev.set(cur);
  }
  return out;
}

// ---------- hail size map ----------
const R = 6378137, mercY = (lat) => R * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const latFromY = (y) => (2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) * 180 / Math.PI;
// Hail size in inches -> palette index (0 is transparent)
export const HAIL_STEPS = [[0.5, '#7dd3fc'], [0.75, '#22c55e'], [1, '#facc15'], [1.25, '#f59e0b'], [1.5, '#f97316'], [1.75, '#ef4444'], [2, '#dc2626'], [2.5, '#be123c'], [3, '#d946ef'], [4, '#a855f7'], [5, '#ffffff']];
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 235];
const PAL = [[0, 0, 0, 0], ...HAIL_STEPS.map(([, c]) => hex(c))];
const MM = 25.4;
const idxFor = (inch) => { let k = 0; for (let i = 0; i < HAIL_STEPS.length; i++) if (inch >= HAIL_STEPS[i][0]) k = i + 1; return k; };

/** Max-pooled Web Mercator PNG of the grid. Returns { png, bounds:[w,s,e,n] }. */
export function renderHail(g, width = 1750) {
  const west = g.lo1 > 180 ? g.lo1 - 360 : g.lo1, north = g.la1;
  const east = west + (g.ni - 1) * g.di, south = north - (g.nj - 1) * g.dj;
  const W = width, xSpan = ((east - west) * Math.PI / 180) * R, y0 = mercY(north), y1 = mercY(south);
  const H = Math.round(W * (y0 - y1) / xSpan);
  const px = new Uint8Array((W + 1) * H);
  const colEdge = new Int32Array(W + 1); for (let c = 0; c <= W; c++) colEdge[c] = Math.min(g.ni, Math.round((c / W) * g.ni));
  for (let r = 0; r < H; r++) {
    const latA = latFromY(y0 - (r / H) * (y0 - y1)), latB = latFromY(y0 - ((r + 1) / H) * (y0 - y1));
    const j0 = Math.max(0, Math.floor((north - latA) / g.dj)), j1 = Math.min(g.nj, Math.max(j0 + 1, Math.ceil((north - latB) / g.dj)));
    const o = r * (W + 1) + 1;
    for (let c = 0; c < W; c++) {
      let m = -1;
      for (let j = j0; j < j1; j++) { const base = j * g.ni; for (let i = colEdge[c]; i < colEdge[c + 1]; i++) { const v = g.vals[base + i]; if (v > m) m = v; } }
      if (m > 0) px[o + c] = idxFor(m / MM);
    }
  }
  return { png: png(W, H, px, PAL), bounds: [west, south, east, north] };
}

/** Largest hail (inches) within km of a point. */
export function hailNear(g, lat, lon, km = 8) {
  const west = g.lo1 > 180 ? g.lo1 - 360 : g.lo1;
  const dj = Math.ceil(km / 111 / g.dj), di = Math.ceil(km / (111 * Math.cos(lat * Math.PI / 180)) / g.di);
  const j = Math.round((g.la1 - lat) / g.dj), i = Math.round((lon - west) / g.di);
  let m = 0;
  for (let y = Math.max(0, j - dj); y <= Math.min(g.nj - 1, j + dj); y++) for (let x = Math.max(0, i - di); x <= Math.min(g.ni - 1, i + di); x++) { const v = g.vals[y * g.ni + x]; if (v > m) m = v; }
  return Math.round((m / MM) * 100) / 100;
}

// ---------- radar nowcast (next hour of rain at a point) ----------
/** Keys (newest last) for a product folder over the last ~2 hours. */
export async function recentKeys(product, now = Date.now()) {
  const days = [...new Set([0, 2].map((h) => day(new Date(now - h * 3600e3))))];
  const keys = (await Promise.all(days.map((d) => list(`CONUS/${product}/${d}/`)))).flat().filter((k) => k.endsWith('.grib2.gz')).sort();
  return keys.filter((k) => keyTime(k) > now - 2 * 3600e3);
}
/** Cuts a box (lat/lon center, half-size in grid cells) out of a decoded grid. */
export function crop(g, lat, lon, half) {
  const west = g.lo1 > 180 ? g.lo1 - 360 : g.lo1;
  const cj = Math.round((g.la1 - lat) / g.dj), ci = Math.round((lon - west) / g.di), n = 2 * half + 1;
  const out = new Float32Array(n * n).fill(-99);
  for (let y = 0; y < n; y++) { const j = cj - half + y; if (j < 0 || j >= g.nj) continue; for (let x = 0; x < n; x++) { const i = ci - half + x; if (i >= 0 && i < g.ni) out[y * n + x] = g.vals[j * g.ni + i]; } }
  return { n, vals: out, cellKm: g.dj * 111 };
}
/** Block-match two crops (older a, newer b), coarsened by `step`, to find how far storms moved (cells, older to newer). */
export function motion(a, b, step = 4, maxShift = 30) {
  const n = a.n, m = Math.floor(n / step);
  const co = (c) => { const o = new Float32Array(m * m); for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { let mx = 0; for (let yy = 0; yy < step; yy++) for (let xx = 0; xx < step; xx++) { const v = c.vals[(y * step + yy) * n + x * step + xx]; if (v > mx) mx = v; } o[y * m + x] = mx >= 15 ? mx : 0; } return o; };
  const A = co(a), B = co(b), S = Math.ceil(maxShift / step);
  let best = { dx: 0, dy: 0, score: -1 }, wet = 0;
  for (let i = 0; i < A.length; i++) if (A[i] > 0) wet++;
  if (wet < 6) return { dx: 0, dy: 0, ok: false };
  for (let dy = -S; dy <= S; dy++) for (let dx = -S; dx <= S; dx++) {
    let s = 0, c = 0;
    for (let y = Math.max(0, -dy); y < Math.min(m, m - dy); y++) for (let x = Math.max(0, -dx); x < Math.min(m, m - dx); x++) {
      const av = A[y * m + x], bv = B[(y + dy) * m + x + dx];
      if (av > 0 || bv > 0) { c++; if (av > 0 && bv > 0) s += 1 - Math.abs(av - bv) / 60; else s -= 0.5; }
    }
    const score = c ? s / Math.sqrt(c) : -1;
    if (score > best.score || (score === best.score && Math.abs(dx) + Math.abs(dy) < Math.abs(best.dx) + Math.abs(best.dy))) best = { dx, dy, score };
  }
  return { dx: best.dx * step, dy: best.dy * step, ok: best.score > 0 };
}
/**
 * Next 60 minutes at the center of crop `b`, moving storms along (dx, dy) cells per `mins` minutes.
 * Returns 5-minute steps of reflectivity (dBZ, max within ~2 km of the upstream point).
 */
export function nowcastSteps(b, mv, mins) {
  const n = b.n, c = (n - 1) / 2, out = [];
  for (let t = 0; t <= 60; t += 5) {
    const sx = Math.round(c - (mv.dx * t) / mins), sy = Math.round(c - (mv.dy * t) / mins);
    let mx = -99;
    for (let y = sy - 2; y <= sy + 2; y++) for (let x = sx - 2; x <= sx + 2; x++) if (x >= 0 && y >= 0 && x < n && y < n) { const v = b.vals[y * n + x]; if (v > mx) mx = v; }
    out.push({ min: t, dbz: Math.round(mx) });
  }
  return out;
}
export const rainWord = (dbz) => (dbz >= 50 ? 'Heavy storms' : dbz >= 40 ? 'Heavy rain' : dbz >= 30 ? 'Moderate rain' : 'Light rain');
/** Plain summary from the steps: { raining, startsIn, endsIn, peak, text } */
export function summarize(steps) {
  const RAIN = 20, wet = steps.map((s) => s.dbz >= RAIN), peak = Math.max(...steps.map((s) => s.dbz));
  const raining = wet[0];
  const first = wet.findIndex(Boolean), stop = raining ? wet.findIndex((w) => !w) : -1;
  let text;
  if (raining) text = stop > 0 ? `${rainWord(peak)} ending in about ${steps[stop].min} min` : `${rainWord(peak)} for at least the next hour`;
  else if (first > 0) { const end = wet.slice(first).findIndex((w) => !w); text = `${rainWord(peak)} starting in about ${steps[first].min} min${end > 0 ? `, lasting about ${steps[first + end].min - steps[first].min} min` : ''}`; }
  else text = 'No rain expected in the next hour';
  return { raining, startsIn: raining ? 0 : first > 0 ? steps[first].min : null, endsIn: stop > 0 ? steps[stop].min : null, peak, text };
}
