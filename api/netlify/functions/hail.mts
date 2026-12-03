import type { Config } from "@netlify/functions";
// @ts-ignore plain JS module
import { latestKey, keyTime, fetchGrib, decodeGrib, renderHail, hailNear, HAIL_STEPS } from "../../lib/mrms.mjs";

// Estimated hail size (MRMS MESH, largest in the last 60 minutes) from NOAA's public MRMS bucket.
//   /api/hail                 -> { time, bounds:[w,s,e,n], url, steps }
//   /api/hail?key=...         -> image/png (Web Mercator, covers bounds)
//   /api/hail?lat=28.1&lon=-80.6&km=8 -> { inches, time }
const PRODUCT = "MESH_Max_60min_00.50";
const cors = { "Access-Control-Allow-Origin": "*" };
const json = (o: unknown, maxAge = 120) => new Response(JSON.stringify(o), {
  headers: { ...cors, "Content-Type": "application/json", "Cache-Control": `public, max-age=${maxAge}`, "Netlify-CDN-Cache-Control": `public, s-maxage=${maxAge}` },
});

let cached: { key: string; grid: any } | null = null;
async function gridFor(key: string) {
  if (cached?.key === key) return cached.grid;
  const grid = decodeGrib(await fetchGrib(key));
  cached = { key, grid };
  return grid;
}

export default async (req: Request) => {
  const q = new URL(req.url).searchParams;
  try {
    const want = q.get("key");
    if (want) {
      if (!/^CONUS\/MESH_Max_60min_00\.50\/\d{8}\/MRMS_MESH_Max_60min_00\.50_\d{8}-\d{6}\.grib2\.gz$/.test(want)) return new Response("Bad key", { status: 400, headers: cors });
      const out = renderHail(await gridFor(want));
      return new Response(out.png, {
        headers: { ...cors, "Content-Type": "image/png", "Cache-Control": "public, max-age=86400, immutable", "Netlify-CDN-Cache-Control": "public, s-maxage=604800, immutable" },
      });
    }
    const key = await latestKey(PRODUCT);
    if (!key) return json({ error: "No hail data right now" }, 60);
    const time = keyTime(key);
    const lat = Number(q.get("lat")), lon = Number(q.get("lon"));
    if (q.has("lat") && Number.isFinite(lat) && Number.isFinite(lon)) {
      const km = Math.min(40, Math.max(1, Number(q.get("km")) || 8));
      return json({ inches: hailNear(await gridFor(key), lat, lon, km), time, km }, 120);
    }
    const u = new URL(req.url); u.search = ""; u.searchParams.set("key", key);
    // bounds are fixed for the CONUS grid; read them from the grid once it's decoded
    const g = await gridFor(key);
    const west = g.lo1 > 180 ? g.lo1 - 360 : g.lo1, north = g.la1;
    return json({ time, url: u.pathname + u.search, bounds: [west, north - (g.nj - 1) * g.dj, west + (g.ni - 1) * g.di, north], steps: HAIL_STEPS }, 120);
  } catch (e) {
    return json({ error: (e as Error).message }, 30);
  }
};

export const config: Config = { path: "/api/hail" };
