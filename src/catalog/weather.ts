// Cloud cover now and over the next hours, from Pirate Weather (https://pirateweather.net).
// It needs a free API key. The key is entered in Setup and kept in this browser's storage; a key in
// a VITE_PIRATE_WEATHER_KEY environment variable at build time is used if Setup has none (note that a
// key built into a public site can be read by anyone who opens it).

export type Hour = { t: number; cloud: number; precip: number; visKm: number | null };
export type Forecast = { at: number; now: Hour; hours: Hour[]; summary: string };

const CACHE_KEY = 'nexstar-webhc:weather';
const MAX_AGE = 30 * 60 * 1000; // refresh at most every 30 minutes (the free plan allows 10,000 calls a month)

export const envKey = (): string => (import.meta.env.VITE_PIRATE_WEATHER_KEY as string | undefined) ?? '';

/** A plain sentence about tonight's clouds, from the hourly forecast. */
export function summarize(now: Hour, hours: Hour[], fmt: (t: number) => string): string {
  const pct = (c: number) => Math.round(c * 100);
  const next = hours.filter((h) => h.t > now.t).slice(0, 8);
  const clear = (h: Hour) => h.cloud < 0.3 && h.precip < 0.3;
  if (now.precip >= 0.5) return 'Rain or snow likely now: keep the telescope covered.';
  if (clear(now)) {
    const worse = next.find((h) => !clear(h));
    return worse ? `Clear now (${pct(now.cloud)}% clouds). Clouds coming: ${pct(worse.cloud)}% by ${fmt(worse.t)}.` : `Clear now (${pct(now.cloud)}% clouds), and staying clear for the next few hours.`;
  }
  const better = next.find(clear);
  return better ? `Cloudy now (${pct(now.cloud)}%). Clearing around ${fmt(better.t)}.` : `Cloudy now (${pct(now.cloud)}%), and no clear spell in the next few hours.`;
}

type Api = {
  currently: { time: number; cloudCover: number; precipProbability: number; visibility?: number };
  hourly: { data: { time: number; cloudCover: number; precipProbability: number; visibility?: number }[] };
};

const hour = (d: Api['currently']): Hour => ({ t: d.time * 1000, cloud: d.cloudCover ?? 0, precip: d.precipProbability ?? 0, visKm: d.visibility ?? null });

/** The forecast for lat/lon, from this browser's cache when it's fresh. */
export async function forecast(key: string, lat: number, lon: number, fmt: (t: number) => string, force = false): Promise<Forecast> {
  const where = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  if (!force) {
    try {
      const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (c && c.where === where && Date.now() - c.f.at < MAX_AGE) return c.f as Forecast;
    } catch {
      /* no cache */
    }
  }
  const url = `https://api.pirateweather.net/forecast/${encodeURIComponent(key)}/${where}?units=si&exclude=minutely,daily,alerts`;
  const r = await fetch(url);
  if (r.status === 401 || r.status === 403) throw new Error('the API key was not accepted');
  if (!r.ok) throw new Error(`weather service: HTTP ${r.status}`);
  const j = (await r.json()) as Api;
  const now = hour(j.currently), hours = j.hourly.data.map(hour);
  const f: Forecast = { at: Date.now(), now, hours, summary: summarize(now, hours, fmt) };
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ where, f }));
  } catch {
    /* storage full or blocked */
  }
  return f;
}
