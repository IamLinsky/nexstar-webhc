// Sky brightness at a location, from David Lorenz's World Atlas of Artificial Night Sky Brightness
// (https://djlorenz.github.io/astronomy/lp/, 2025 VIIRS data; a re-calculation of Cinzano's atlas).
// The atlas publishes raw brightness tiles (5° × 5°, 600 × 600 points at 1/120°), gzip-compressed and
// served with CORS, which is what its own map uses for point queries. Read the same way here.

const YEAR = 2025;
const CACHE = 'nexstar-webhc-lp-v1';

export type LpReading = {
  ratio: number; // artificial / natural sky brightness
  sqm: number; // zenith brightness, magnitudes per square arcsecond (higher = darker)
  name: string; // City / Suburban / Country / Very dark sky
  pen: number; // 0..1 penalty for faint objects (see advisor.ts)
};

/** Turn a brightness ratio into our reading. */
export function fromRatio(ratio: number): LpReading {
  const sqm = 22.0 - (5.0 * Math.log(1.0 + ratio)) / Math.log(100);
  const name = sqm >= 21.5 ? 'Very dark sky' : sqm >= 20.8 ? 'Country sky' : sqm >= 19.6 ? 'Suburban sky' : 'City sky';
  // 22 → ~0.03 (pristine), 21 → 0.2, 20 → 0.42, 19 → 0.64, 18 → 0.87
  const pen = Math.max(0.03, Math.min(0.95, (21.9 - sqm) / 4.5));
  return { ratio, sqm, name, pen };
}

async function tile(url: string): Promise<Int8Array> {
  let cache: Cache | null = null;
  try {
    cache = await caches.open(CACHE);
  } catch {
    /* no Cache Storage */
  }
  let res = cache ? await cache.match(url) : undefined;
  if (!res) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`light-pollution tile: HTTP ${r.status}`);
    if (cache) await cache.put(url, r.clone()).catch(() => {});
    res = r;
  }
  const raw = res.body!.pipeThrough(new DecompressionStream('gzip'));
  return new Int8Array(await new Response(raw).arrayBuffer());
}

/** Sky brightness at lat/lon (nearest 1/120° grid point). Throws outside the atlas (beyond 65°S–75°N). */
export async function lpAt(lat: number, lon: number): Promise<LpReading> {
  const fromDateLine = (((lon + 180) % 360) + 360) % 360;
  const fromStart = lat + 65;
  const tx = Math.floor(fromDateLine / 5) + 1, ty = Math.floor(fromStart / 5) + 1;
  if (ty < 1 || ty > 28) throw new Error('outside the light-pollution atlas');
  const ix = Math.round(120 * (fromDateLine - 5 * (tx - 1) + 1 / 240));
  const iy = Math.round(120 * (fromStart - 5 * (ty - 1) + 1 / 240));
  const d = await tile(`https://djlorenz.github.io/astronomy/binary_tiles/${YEAR}/binary_tile_${tx}_${ty}.dat.gz`);
  // The lower-left corner is a 2-byte value; after that each byte is the change from the neighbour:
  // first up the left column (latitude), then along the row (longitude).
  let v = 128 * d[0] + d[1];
  for (let i = 1; i < iy; i++) v += d[600 * i + 1];
  for (let i = 1; i < ix; i++) v += d[600 * (iy - 1) + 1 + i];
  const ratio = (5.0 / 195.0) * (Math.exp(0.0195 * v) - 1.0);
  return fromRatio(ratio);
}

export const LP_CREDIT = 'Light pollution: World Atlas of Artificial Night Sky Brightness, D. Lorenz (2025 data)';
