import type { Config } from "@netlify/functions";
// Newest raw photos from NASA's Perseverance rover (public domain).
//   /api/mars -> { sol, photos: [{ small, large, sol, taken, camera }] }
const cors = { "Access-Control-Allow-Origin": "*" };
const json = (o: unknown, maxAge = 1800) => new Response(JSON.stringify(o), {
  headers: { ...cors, "Content-Type": "application/json", "Cache-Control": `public, max-age=${maxAge}`, "Netlify-CDN-Cache-Control": `public, s-maxage=${maxAge}` },
});
const NICE = /MCZ|NAVCAM|HAZ|SHERLOC_WATSON|SKYCAM|CACHECAM/;

export default async () => {
  try {
    const r = await fetch("https://mars.nasa.gov/rss/api/?feed=raw_images&category=mars2020&feedtype=json&num=100&page=0&order=sol+desc", { signal: AbortSignal.timeout(10000) });
    const j: any = await r.json();
    const imgs = (j.images || []).filter((i: any) => i.image_files?.medium);
    const pick = [...imgs.filter((i: any) => NICE.test(i.camera?.instrument || "")), ...imgs].filter((v, i, a) => a.indexOf(v) === i).slice(0, 12);
    return json({
      sol: imgs[0]?.sol ?? null,
      photos: pick.map((i: any) => ({ small: i.image_files.small, large: i.image_files.large || i.image_files.medium, sol: i.sol, taken: i.date_taken_utc, camera: (i.camera?.instrument || "").replace(/_/g, " ") })),
    });
  } catch (e) {
    return json({ error: (e as Error).message, photos: [] }, 120);
  }
};

export const config: Config = { path: "/api/mars" };
