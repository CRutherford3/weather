import type { Config } from "@netlify/functions";
// @ts-ignore plain JS module
import { listHooks, saveHookRaw, getAccount, rank } from "../../lib/billing.mjs";
// @ts-ignore plain JS module
import { latestKey, fetchGrib, decodeGrib, hailNear } from "../../lib/mrms.mjs";

// Every 5 minutes: sends Pro users' alert webhooks for their saved places.
// Payload: { type: "alert" | "hail", app, place:{name,lat,lon}, event, headline, severity, urgency, expires, text, link, time }
const WARN = /Warning|Emergency|Civil Danger|Shelter In Place|Evacuation|Child Abduction|Blue Alert|Hazardous Materials|Radiological|911 Telephone Outage/;
const NWS = { headers: { Accept: "application/geo+json", "User-Agent": "DopplerIQ (support@dialcheck.io)" } };

async function post(url: string, body: unknown) {
  try {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "User-Agent": "DopplerIQ-Webhook/1.0" }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) });
    return r.ok;
  } catch { return false; }
}

export default async () => {
  const hooks = await listHooks().catch(() => []);
  if (!hooks.length) return;
  let hailGrid: any = null;
  try { const k = await latestKey("MESH_Max_60min_00.50"); if (k) hailGrid = decodeGrib(await fetchGrib(k)); } catch { /* skip hail this round */ }
  for (const h of hooks) {
    try {
      const acct = await getAccount(h.email);
      if (rank(acct.plan) < rank("pro")) continue; // plan lapsed
      const sent = new Set<string>(h.sent || []), hail = { ...(h.hail || {}) };
      let changed = false;
      for (const p of (h.places || []).slice(0, 10)) {
        const r = await fetch(`https://api.weather.gov/alerts/active?point=${p.lat.toFixed(4)},${p.lon.toFixed(4)}`, NWS).then((x) => (x.ok ? x.json() : null)).catch(() => null);
        for (const f of r?.features || []) {
          const a = f.properties, id = `${a.id}|${p.lat.toFixed(2)},${p.lon.toFixed(2)}`;
          if (!WARN.test(a.event || "") || sent.has(id)) continue;
          sent.add(id); changed = true;
          await post(h.url, { type: "alert", app: "DopplerIQ", place: p, event: a.event, headline: a.headline, severity: a.severity, urgency: a.urgency, expires: a.ends || a.expires, text: (a.description || "").slice(0, 2000), instruction: (a.instruction || "").slice(0, 1000), link: a["@id"] || a.id, time: new Date().toISOString() });
        }
        if (hailGrid) {
          const inches = hailNear(hailGrid, p.lat, p.lon, 16), k = `${p.lat.toFixed(2)},${p.lon.toFixed(2)}`;
          if (inches >= 1 && (!hail[k] || Date.now() - hail[k] > 3600e3)) {
            hail[k] = Date.now(); changed = true;
            await post(h.url, { type: "hail", app: "DopplerIQ", place: p, event: "Hail estimated by radar", headline: `Hail up to ${inches.toFixed(1)} inches within about 10 miles of ${p.name} in the last hour`, inches, time: new Date().toISOString() });
          }
        }
      }
      if (changed) await saveHookRaw(h._key, { ...h, _key: undefined, sent: [...sent].slice(-300), hail });
    } catch (e) { console.log("webhook error", (e as Error).message); }
  }
};

export const config: Config = { schedule: "*/10 * * * *" };
