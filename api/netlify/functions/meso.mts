import type { Config } from "@netlify/functions";
// Where NOAA has pointed the GOES mesoscale sectors right now. These sectors are scanned every 30 to 60 seconds
// and get moved to wherever severe weather, hurricanes or fires are happening.
//   /api/meso -> { sectors: [{ sat:'G19', lat:'36N', lon:'70W', label, latN, lonE, img, page }] }
const cors = { "Access-Control-Allow-Origin": "*" };
const json = (o: unknown, maxAge = 300) => new Response(JSON.stringify(o), {
  headers: { ...cors, "Content-Type": "application/json", "Cache-Control": `public, max-age=${maxAge}`, "Netlify-CDN-Cache-Control": `public, s-maxage=${maxAge}` },
});
const deg = (s: string) => { const m = s.match(/^(\d+(?:\.\d+)?)([NSEW])$/); return m ? (+m[1]) * (/[SW]/.test(m[2]) ? -1 : 1) : NaN; };

export default async () => {
  try {
    const out: any[] = [];
    for (const sat of ["G19", "G18"]) {
      const html = await fetch(`https://www.star.nesdis.noaa.gov/GOES/meso_index.php?sat=${sat}`, { headers: { "User-Agent": "DopplerIQ (support@dialcheck.io)" }, signal: AbortSignal.timeout(10000) }).then((r) => (r.ok ? r.text() : ""));
      const re = /meso\.php\?sat=(G1[89])&(?:amp;)?lat=(\d+(?:\.\d+)?[NS])&(?:amp;)?lon=(\d+(?:\.\d+)?[EW])[^>]*>([^<]*)</g;
      let m;
      while ((m = re.exec(html))) {
        const [, s, lat, lon, label] = m;
        if (out.some((x) => x.sat === s && x.lat === lat && x.lon === lon)) continue;
        const n = s.slice(1);
        out.push({
          sat: s, lat, lon, label: label.replace(/&deg;/g, "°").replace(/^\d+°[NS] - \d+°[EW] - /, "").replace(/\s+/g, " ").trim() || `${lat} ${lon}`, latN: deg(lat), lonE: deg(lon),
          img: `https://cdn.star.nesdis.noaa.gov/GOES${n}/ABI/MESO/${lat}-${lon}/GEOCOLOR/1000x1000.jpg`,
          page: `https://www.star.nesdis.noaa.gov/GOES/meso.php?sat=${s}&lat=${lat}&lon=${lon}`,
        });
      }
    }
    return json({ sectors: out });
  } catch (e) {
    return json({ error: (e as Error).message, sectors: [] }, 60);
  }
};

export const config: Config = { path: "/api/meso" };
