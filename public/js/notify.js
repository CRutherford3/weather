// Plus: browser notifications for saved places while DopplerIQ is open in a tab.
// - New NWS warnings (tornado, severe thunderstorm, flash flood, and other warnings) for any saved place or your location
// - Non-weather emergency messages (evacuations, shelter in place, child abduction, civil danger and more)
// - "Rain starting soon" for your location, from radar (storm motion), falling back to the 15-minute forecast
// - Large hail estimated by radar near a saved place, new or strengthening tropical storms, and nearby earthquakes
// The iPhone, iPad and Mac apps do the same in the background.
import { store, getData, toast } from './util.js';
import { has } from './plan.js';

const NWS = { headers: { Accept: 'application/geo+json' } };
const SEVERE = /Tornado|Severe Thunderstorm|Flash Flood|Hurricane|Tropical Storm|Storm Surge|Extreme Wind|Blizzard|Ice Storm|Winter Storm Warning|Extreme Heat Warning|Extreme Cold Warning|Special Marine|Tsunami|Dust Storm Warning|Avalanche Warning|Volcano Warning|Earthquake Warning/;
// Non-weather emergency messages sent through the same NWS alert system
const EMERGENCY = /Civil Emergency|Civil Danger|Evacuation Immediate|Shelter In Place|Child Abduction|Law Enforcement Warning|Local Area Emergency|Hazardous Materials|Nuclear Power Plant|Radiological Hazard|Fire Warning|911 Telephone Outage|Blue Alert/;
let timer = null, getPlaces = () => [], getHere = () => null;

export const enabled = () => !!store.get('notify', false) && has('plus') && 'Notification' in window && Notification.permission === 'granted';

export async function setEnabled(on) {
  if (!on) { store.set('notify', false); stop(); return false; }
  if (!('Notification' in window)) { toast('This browser does not support notifications'); return false; }
  const p = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (p !== 'granted') { toast('Notifications are blocked for this site in your browser settings'); return false; }
  store.set('notify', true); start(); check();
  return true;
}

export function initNotify(places, here) {
  getPlaces = places; getHere = here;
  if (enabled()) start();
  window.addEventListener('plan', () => (enabled() ? start() : stop()));
}
function start() { stop(); timer = setInterval(check, 3 * 60e3); setTimeout(check, 4000); }
function stop() { clearInterval(timer); timer = null; }

const seen = () => new Set(store.get('notifySeen', []));
function remember(ids) { store.set('notifySeen', [...ids].slice(-300)); }
function show(title, body, tag) {
  try { const n = new Notification(title, { body, tag, icon: '/icons/icon.svg' }); n.onclick = () => { window.focus(); n.close(); }; } catch { /* some browsers need a service worker */ }
}

export async function check() {
  if (!enabled()) return;
  const places = [...getPlaces()];
  const here = getHere();
  if (here && !places.some((p) => Math.abs(p.lat - here.lat) < 0.02 && Math.abs(p.lon - here.lon) < 0.02)) places.unshift({ ...here, name: here.name || 'Your location' });
  const ids = seen();
  for (const p of places.slice(0, 10)) {
    try {
      const j = await getData(`https://api.weather.gov/alerts/active?point=${(+p.lat).toFixed(4)},${(+p.lon).toFixed(4)}`, { ...NWS, cache: 60e3 });
      for (const f of j.features || []) {
        const a = f.properties; if (!(SEVERE.test(a.event) || EMERGENCY.test(a.event)) || ids.has(a.id)) continue;
        ids.add(a.id);
        show(`${a.event} · ${p.name}`, a.headline || a.description?.slice(0, 160) || '', a.id);
      }
    } catch { /* try again next round */ }
  }
  // Rain starting soon at your location (once per dry spell): radar first, 15-minute forecast as a backup
  if (here) {
    try {
      const wasRaining = store.get('notifyRain', false);
      let now = null, soon = null;
      try {
        const r = await getData(`/api/nowcast?lat=${(Math.round(here.lat * 20) / 20).toFixed(2)}&lon=${(Math.round(here.lon * 20) / 20).toFixed(2)}`, { cache: 2 * 60e3, noProxy: true });
        if (r && !r.error) { now = r.raining; soon = r.startsIn; if (!now && soon != null && soon <= 30 && !wasRaining) { show(`Rain starting soon · ${here.name || 'your location'}`, r.text + '.', 'rain'); store.set('notifyRain', true); } }
      } catch { /* outside the US or radar unavailable */ }
      if (now == null) {
        const j = await getData(`https://api.open-meteo.com/v1/forecast?latitude=${here.lat}&longitude=${here.lon}&minutely_15=precipitation&forecast_minutely_15=3&past_minutely_15=1`, { cache: 5 * 60e3 });
        const pr = j.minutely_15?.precipitation || [];
        now = (pr[0] || 0) >= 0.1; const i = pr.slice(1).findIndex((x) => x >= 0.1); soon = i >= 0 ? (i + 1) * 15 : null;
        if (!now && soon != null && !wasRaining) { show(`Rain starting soon · ${here.name || 'your location'}`, `Rain is expected within about ${soon} minutes.`, 'rain'); store.set('notifyRain', true); }
      }
      if (!now && soon == null) store.set('notifyRain', false);
    } catch { /* ignore */ }
  }
  // Large hail estimated by radar near a saved place (1 inch or bigger within about 10 miles), once per place per hour
  const hailSeen = store.get('notifyHail', {});
  for (const p of places.slice(0, 10)) {
    try {
      const r = await getData(`/api/hail?lat=${(+p.lat).toFixed(1)}&lon=${(+p.lon).toFixed(1)}&km=20`, { cache: 2 * 60e3, noProxy: true });
      const key = `${(+p.lat).toFixed(2)},${(+p.lon).toFixed(2)}`;
      if (r?.inches >= 1 && (!hailSeen[key] || Date.now() - hailSeen[key] > 3600e3)) {
        hailSeen[key] = Date.now();
        show(`Hail near ${p.name}`, `Radar estimates hail up to ${r.inches.toFixed(1)} inches within about 10 miles in the last hour.`, `hail-${key}`);
      }
    } catch { /* ignore */ }
  }
  store.set('notifyHail', hailSeen);
  // Tropical: a new storm, or one that strengthens (depression -> storm -> hurricane)
  try {
    const j = await getData('https://www.nhc.noaa.gov/CurrentStorms.json', { proxyFirst: true, cache: 10 * 60e3 });
    const rank = { TD: 1, PTC: 1, STD: 1, TS: 2, STS: 2, HU: 3 };
    const prev = store.get('notifyTropics', null), next = {};
    for (const st of j.activeStorms || []) {
      const r = rank[st.classification] || 1; next[st.id] = r;
      const kind = st.classification === 'HU' ? 'Hurricane' : /TS/.test(st.classification) ? 'Tropical Storm' : st.classification === 'PTC' ? 'Potential Tropical Cyclone' : 'Tropical Depression';
      if (prev && !(st.id in prev)) show(`New ${kind}: ${st.name}`, `The National Hurricane Center is now tracking ${kind} ${st.name}.`, `trop-${st.id}`);
      else if (prev && r > prev[st.id]) show(`${st.name} is now a ${kind}`, `${st.name} strengthened. Maximum winds about ${Math.round((st.intensity || 0) * 1.15)} mph.`, `trop-${st.id}-${r}`);
    }
    store.set('notifyTropics', next);
  } catch { /* ignore */ }
  // Earthquakes: magnitude 4.5+ within 250 miles, or 3+ within 50 miles, of a saved place
  try {
    const j = await getData('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson', { cache: 5 * 60e3 });
    const qs = new Set(store.get('notifyQuakes', []));
    const mi = (a, b, c, d) => { const R = 3959, x = (c - a) * Math.PI / 180, y = (d - b) * Math.PI / 180; const h = Math.sin(x / 2) ** 2 + Math.cos(a * Math.PI / 180) * Math.cos(c * Math.PI / 180) * Math.sin(y / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
    for (const f of j.features || []) {
      const m = f.properties.mag, [qlon, qlat] = f.geometry.coordinates;
      if (qs.has(f.id) || Date.now() - f.properties.time > 3 * 3600e3) continue;
      const near = places.find((p) => { const d = mi(+p.lat, +p.lon, qlat, qlon); return (m >= 4.5 && d <= 250) || (m >= 3 && d <= 50); });
      if (near) { qs.add(f.id); show(`Earthquake M${m.toFixed(1)} near ${near.name}`, f.properties.place || '', `quake-${f.id}`); }
    }
    store.set('notifyQuakes', [...qs].slice(-200));
  } catch { /* ignore */ }
  remember(ids);
}
