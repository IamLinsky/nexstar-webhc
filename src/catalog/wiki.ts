// A short summary and a picture from Wikipedia (CC BY-SA) for the selected object, cached in this browser.
import type { SkyObject } from './objects';

export type WikiSummary = { title: string; extract: string; url: string; thumb?: string };

const KEY = 'nexstar-webhc:wiki';
const SPECIAL: Record<string, string> = {
  moon: 'Moon', mercury: 'Mercury (planet)', dbl: 'Double Cluster', mizar: 'Mizar and Alcor', albireo: 'Albireo',
};

/** Article titles to try, most likely first. */
export function wikiTitles(o: SkyObject): string[] {
  if (SPECIAL[o.id]) return [SPECIAL[o.id]];
  if (o.type === 'planet') return [o.name];
  const m = (o.cat ?? o.id).match(/^M\s?(\d+)$/);
  if (m) return [`Messier ${m[1]}`];
  if (o.id.startsWith('ngc:')) return [o.name !== o.cat ? o.name : '', o.cat!].filter(Boolean);
  if (o.type === 'star') return [o.name, `${o.name} (star)`];
  return [o.name];
}

function readCache(): Record<string, WikiSummary | null> {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}');
  } catch {
    return {};
  }
}

/** The first two sentences of the article's summary, or null if there's no good article. */
export async function wikiSummary(o: SkyObject): Promise<WikiSummary | null> {
  const cache = readCache();
  if (o.id in cache) return cache[o.id];
  let found: WikiSummary | null = null;
  for (const t of wikiTitles(o)) {
    const r = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(t.replace(/ /g, '_'))}`);
    if (!r.ok) continue;
    const j = await r.json();
    if (j.type === 'disambiguation' || !j.extract) continue;
    const sentences = (j.extract as string).match(/[^.!?]+[.!?]+(\s|$)/g) ?? [j.extract];
    found = { title: j.title, extract: sentences.slice(0, 2).join('').trim(), url: j.content_urls?.desktop?.page, thumb: j.thumbnail?.source };
    break;
  }
  cache[o.id] = found;
  try {
    // keep the cache small: the 200 most recent
    const keys = Object.keys(cache);
    for (const k of keys.slice(0, Math.max(0, keys.length - 200))) delete cache[k];
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    /* storage full */
  }
  return found;
}
