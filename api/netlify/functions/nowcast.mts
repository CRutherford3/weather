import type { Config } from "@netlify/functions";
// @ts-ignore plain JS module
import { recentKeys, keyTime, fetchGrib, decodeGrib, crop, motion, nowcastSteps, summarize } from "../../lib/mrms.mjs";

// Next hour of rain at a point, from radar: takes NOAA's MRMS composite reflectivity now and ~10 minutes ago,
// works out which way and how fast the storms are moving, and slides them forward.
//   /api/nowcast?lat=28.08&lon=-80.61 -> { text, raining, startsIn, endsIn, peak, steps:[{min,dbz}], time, motion }
const PRODUCT = "MergedReflectivityQCComposite_00.50";
const cors = { "Access-Control-Allow-Origin": "*" };
const json = (o: unknown, maxAge = 120) => new Response(JSON.stringify(o), {
  headers: { ...cors, "Content-Type": "application/json", "Cache-Control": `public, max-age=${maxAge}`, "Netlify-CDN-Cache-Control": `public, s-maxage=${maxAge}` },
});

const grids = new Map<string, any>();
async function grid(key: string) {
  if (grids.has(key)) return grids.get(key);
  const g = decodeGrib(await fetchGrib(key));
  grids.set(key, g);
  while (grids.size > 3) grids.delete(grids.keys().next().value as string);
  return g;
}

export default async (req: Request) => {
  const q = new URL(req.url).searchParams;
  const lat = Number(q.get("lat")), lon = Number(q.get("lon"));
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < 20 || lat > 55 || lon < -130 || lon > -60) return json({ error: "US lat and lon required" }, 3600);
  try {
    const keys = await recentKeys(PRODUCT);
    if (keys.length < 2) return json({ error: "Radar data unavailable right now" }, 60);
    const kb = keys[keys.length - 1], tb = keyTime(kb);
    // older scan closest to 10 minutes before the newest
    const ka = keys.slice(0, -1).reduce((best: string, k: string) => (Math.abs(tb - keyTime(k) - 600e3) < Math.abs(tb - keyTime(best) - 600e3) ? k : best), keys[0]);
    const mins = Math.max(2, (tb - keyTime(ka)) / 60e3);
    const [ga, gb] = await Promise.all([grid(ka), grid(kb)]);
    const half = 150; // ~165 km each way
    const a = crop(ga, lat, lon, half), b = crop(gb, lat, lon, half);
    const mv = motion(a, b);
    if (q.get("debug")) {
      let mx = -999, mi = 0, wet = 0; b.vals.forEach((v: number, i: number) => { if (v > mx) { mx = v; mi = i; } if (v >= 20) wet++; });
      const n = b.n, dy = Math.floor(mi / n) - half, dx = (mi % n) - half;
      return json({ ka, kb, maxDbz: mx, wetCells: wet, maxAt: { lat: +(lat - dy * gb.dj).toFixed(3), lon: +(lon + dx * gb.di).toFixed(3) }, mv, grid: { ni: gb.ni, nj: gb.nj, la1: gb.la1, lo1: gb.lo1, di: gb.di } }, 30);
    }
    const steps = nowcastSteps(b, mv.ok ? mv : { dx: 0, dy: 0 }, mins);
    const sum = summarize(steps);
    const kmh = Math.round((Math.hypot(mv.dx, mv.dy) * b.cellKm) / mins * 60);
    const dir = Math.round((Math.atan2(mv.dx, -mv.dy) * 180 / Math.PI + 360) % 360); // direction storms move toward
    return json({ ...sum, steps, time: tb, motion: { mph: Math.round(kmh * 0.621), toward: dir, ok: mv.ok } }, 120);
  } catch (e) {
    return json({ error: (e as Error).message }, 30);
  }
};

export const config: Config = { path: "/api/nowcast" };
