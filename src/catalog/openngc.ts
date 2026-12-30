// More deep-sky objects for the search list: OpenNGC (CC BY-SA 4.0, https://github.com/mattiaverga/OpenNGC),
// fetched from jsDelivr at a pinned version and cached. Only objects a small telescope can show
// (magnitude ≤ 11.5) or that have a common name are kept: about 1,300 of 14,000.
import type { ObjType, SkyObject } from './objects';

const URL = 'https://cdn.jsdelivr.net/gh/mattiaverga/OpenNGC@20260501/database_files/NGC.csv';
const CACHE = 'nexstar-webhc-data-v1';
export const NGC_CREDIT = 'Deep-sky catalogue: OpenNGC by Mattia Verga (CC BY-SA 4.0)';

const TYPE: Record<string, ObjType> = {
  G: 'galaxy', GPair: 'galaxy', GTrpl: 'galaxy', GGroup: 'galaxy',
  OCl: 'cluster', GCl: 'cluster', '*Ass': 'cluster', 'Cl+N': 'nebula',
  PN: 'nebula', HII: 'nebula', EmN: 'nebula', RfN: 'nebula', Neb: 'nebula', SNR: 'nebula', DrkN: 'nebula', Nova: 'other',
};
const ICON: Record<ObjType, string> = { moon: '🌔', planet: '🪐', star: '⭐', cluster: '✨', nebula: '☁️', galaxy: '🌀', other: '•' };

const hms = (s: string) => { const [h, m, x] = s.split(':').map(Number); return (h + m / 60 + x / 3600) * 15; };
const dms = (s: string) => { const sg = s.trim().startsWith('-') ? -1 : 1; const [d, m, x] = s.replace(/^[+-]/, '').split(':').map(Number); return sg * (d + m / 60 + x / 3600); };
const num = (s: string) => (s === '' || s === undefined ? NaN : Number(s));

/** Parse NGC.csv into pickable objects (Messier objects are left out: they come from the Messier list). */
export function parseOpenNGC(csv: string): SkyObject[] {
  const lines = csv.split('\n');
  const h = lines[0].split(';');
  const col = (n: string) => h.indexOf(n);
  const [iName, iType, iRA, iDec, iCon, iMaj, iB, iV, iM, iCommon] = ['Name', 'Type', 'RA', 'Dec', 'Const', 'MajAx', 'B-Mag', 'V-Mag', 'M', 'Common names'].map(col);
  const out: SkyObject[] = [];
  for (let k = 1; k < lines.length; k++) {
    const x = lines[k].split(';');
    if (x.length < h.length - 2) continue;
    const type = TYPE[x[iType]];
    if (!type || x[iM] || !x[iRA] || !x[iDec]) continue;
    const mag = Number.isFinite(num(x[iV])) ? num(x[iV]) : num(x[iB]);
    const common = (x[iCommon] || '').split(',')[0].trim();
    if (!(mag <= 11.5) && !common) continue;
    const id = x[iName].replace(/^(NGC|IC)0*/, '$1 ');
    out.push({
      id: `ngc:${x[iName]}`,
      name: common || id,
      cat: id,
      con: x[iCon],
      type,
      icon: ICON[type],
      ra: hms(x[iRA]),
      dec: dms(x[iDec]),
      mag: Number.isFinite(mag) ? mag : 13,
      sizeArcmin: Number.isFinite(num(x[iMaj])) ? num(x[iMaj]) : 3,
      wow: common ? 3 : 1,
    });
  }
  return out;
}

export async function loadOpenNGC(): Promise<SkyObject[]> {
  let cache: Cache | null = null;
  try {
    cache = await caches.open(CACHE);
  } catch {
    /* no Cache Storage */
  }
  let res = cache ? await cache.match(URL) : undefined;
  if (!res) {
    const r = await fetch(URL);
    if (!r.ok) throw new Error(`OpenNGC: HTTP ${r.status}`);
    if (cache) await cache.put(URL, r.clone()).catch(() => {});
    res = r;
  }
  return parseOpenNGC(await res.text());
}
