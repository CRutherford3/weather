import type { Config } from "@netlify/functions";
// Radar picture with counties, interstates and warnings for the Watch and TV apps (Iowa Environmental Mesonet radmap),
// cached at our CDN so IEM sees one request per area every few minutes.
//   /api/radmap?lat=28.1&lon=-80.6&w=400&h=400&span=3[&ts=202612030140]   (span = degrees of latitude shown, ts = past time in UTC, 5-minute steps)
export default async (req: Request) => {
  const q = new URL(req.url).searchParams;
  const lat = Math.round(Number(q.get("lat")) * 10) / 10, lon = Math.round(Number(q.get("lon")) * 10) / 10;
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < 15 || lat > 60 || lon < -135 || lon > -60) return new Response("US lat/lon required", { status: 400 });
  const w = Math.min(1920, Math.max(100, Number(q.get("w")) || 400)), h = Math.min(1080, Math.max(100, Number(q.get("h")) || 400));
  const span = Math.min(12, Math.max(1, Number(q.get("span")) || 3));
  const tsq = q.get("ts") || "";
  if (tsq && !/^\d{12}$/.test(tsq)) return new Response("ts must be YYYYMMDDHHMM", { status: 400 });
  const ago = tsq ? 1 : 0;
  const dLat = span / 2, dLon = (span / 2) * (w / h) / Math.cos(lat * Math.PI / 180);
  const ts = tsq;
  const t = tsq ? new Date(Date.UTC(+tsq.slice(0, 4), +tsq.slice(4, 6) - 1, +tsq.slice(6, 8), +tsq.slice(8, 10), +tsq.slice(10, 12))) : new Date();
  const url = `https://mesonet.agron.iastate.edu/GIS/radmap.php?width=${w}&height=${h}&bbox=${(lon - dLon).toFixed(2)},${(lat - dLat).toFixed(2)},${(lon + dLon).toFixed(2)},${(lat + dLat).toFixed(2)}&layers[]=uscounties&layers[]=interstates&layers[]=nexrad&layers[]=sbw${ago ? `&ts=${ts}` : ""}`;
  try {
    const r = await fetch(url, { headers: { "User-Agent": "DopplerIQ (support@dialcheck.io)" }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) return new Response("Radar image unavailable", { status: 502 });
    return new Response(await r.arrayBuffer(), {
      headers: { "Content-Type": "image/png", "Access-Control-Allow-Origin": "*", "Cache-Control": `public, max-age=${ago ? 86400 : 240}`, "Netlify-CDN-Cache-Control": `public, s-maxage=${ago ? 86400 : 240}`, "X-Radar-Time": t.toISOString() },
    });
  } catch {
    return new Response("Radar image unavailable", { status: 502 });
  }
};

export const config: Config = { path: "/api/radmap" };
