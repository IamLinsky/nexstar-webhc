// Star, constellation and Messier data from d3-celestial (BSD-3), fetched at runtime from
// jsDelivr at a pinned version and kept in Cache Storage so later visits work offline.
import { eqjVec } from '../astro/sky';

const BASE = 'https://cdn.jsdelivr.net/gh/ofrohn/d3-celestial@0.7.32/data/';
const CACHE = 'nexstar-webhc-data-v1';

async function getJson<T>(file: string): Promise<T> {
  const url = BASE + file;
  let cache: Cache | null = null;
  try {
    cache = await caches.open(CACHE);
    const hit = await cache.match(url);
    if (hit) return hit.json();
  } catch {
    /* Cache Storage unavailable (e.g. insecure context): fetch every time */
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
  if (cache) await cache.put(url, res.clone()).catch(() => {});
  return res.json();
}

export type Stars = {
  n: number;
  /** EQJ unit vectors, 3 floats per star. */
  v: Float32Array;
  mag: Float32Array;
  bv: Float32Array;
  hip: Int32Array;
};
export type NamedStar = { hip: number; name: string; ra: number; dec: number; mag: number; con: string };
export type ConLines = { con: string; lines: Float32Array[] }[]; // each line: EQJ vectors, 3 per point
export type ConLabel = { con: string; name: string; v: Float32Array };
export type Messier = { id: string; name: string; alt: string; type: string; ra: number; dec: number; mag: number; sizeArcmin: number };

type Feature<P, G> = { id: any; properties: P; geometry: G };
type FC<P, G> = { features: Feature<P, G>[] };
type Pt = { coordinates: [number, number] };

export type SkyData = { stars: Stars; named: NamedStar[]; lines: ConLines; labels: ConLabel[]; messier: Messier[] };

let loading: Promise<SkyData> | null = null;

export function loadSkyData(): Promise<SkyData> {
  return (loading ??= load().catch((e) => {
    loading = null;
    throw e;
  }));
}

const ra360 = (lon: number) => (lon + 360) % 360;

async function load(): Promise<SkyData> {
  const [starFc, names, lineFc, conFc, mesFc] = await Promise.all([
    getJson<FC<{ mag: number; bv: string }, Pt>>('stars.6.json'),
    getJson<Record<string, { name: string; c: string }>>('starnames.json'),
    getJson<FC<unknown, { coordinates: [number, number][][] }>>('constellations.lines.json'),
    getJson<FC<{ name: string }, Pt>>('constellations.json'),
    getJson<FC<{ name: string; alt: string; type: string; mag: number; dim: string }, Pt>>('messier.json'),
  ]);

  const fs = starFc.features;
  const stars: Stars = {
    n: fs.length,
    v: new Float32Array(fs.length * 3),
    mag: new Float32Array(fs.length),
    bv: new Float32Array(fs.length),
    hip: new Int32Array(fs.length),
  };
  const named: NamedStar[] = [];
  fs.forEach((f, i) => {
    const [lon, dec] = f.geometry.coordinates;
    stars.v.set(eqjVec(ra360(lon), dec), i * 3);
    stars.mag[i] = f.properties.mag;
    stars.bv[i] = parseFloat(f.properties.bv) || 0.6;
    stars.hip[i] = Number(f.id) || 0;
    const nm = names[String(f.id)];
    if (nm?.name) named.push({ hip: Number(f.id), name: nm.name, ra: ra360(lon), dec, mag: f.properties.mag, con: nm.c });
  });

  const lines: ConLines = lineFc.features.map((f) => ({
    con: String(f.id),
    lines: f.geometry.coordinates.map((ln) => {
      const a = new Float32Array(ln.length * 3);
      ln.forEach(([lon, dec], j) => a.set(eqjVec(ra360(lon), dec), j * 3));
      return a;
    }),
  }));
  const labels: ConLabel[] = conFc.features.map((f) => ({
    con: String(f.id),
    name: f.properties.name,
    v: Float32Array.from(eqjVec(ra360(f.geometry.coordinates[0]), f.geometry.coordinates[1])),
  }));
  const messier: Messier[] = mesFc.features.map((f) => {
    const [lon, dec] = f.geometry.coordinates;
    const dims = String(f.properties.dim || '').split('x').map(Number).filter((x) => x > 0);
    return {
      id: String(f.id),
      name: String(f.properties.name),
      alt: f.properties.alt || '',
      type: f.properties.type,
      ra: ra360(lon),
      dec,
      mag: f.properties.mag,
      sizeArcmin: dims.length ? Math.max(...dims) : 5,
    };
  });
  return { stars, named, lines, labels, messier };
}
