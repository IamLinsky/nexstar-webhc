// Everything you can pick: curated favourites (with kid facts), planets and the Moon, the
// Messier list and named bright stars. Positions are computed for any moment.
import type { PlanetId, SkyFrame } from '../astro/sky';
import type { AltAz } from '../astro/vec';
import type { SkyData } from './data';

export type ObjType = 'moon' | 'planet' | 'star' | 'cluster' | 'nebula' | 'galaxy' | 'other';

export type SkyObject = {
  id: string;
  name: string;
  type: ObjType;
  icon: string;
  cat?: string; // catalogue designation, e.g. M42
  con?: string;
  fact?: string;
  stats?: Record<string, string>;
  wow: number; // 0..10, how exciting for a child
  lp?: number; // 0..1, how much city light and moonlight wash it out (see advisor.ts)
  mag: number;
  sizeArcmin: number;
  ra?: number; // J2000 degrees
  dec?: number;
  planet?: PlanetId;
};

export function position(o: SkyObject, f: SkyFrame, refract = false): AltAz {
  if (o.planet) return f.body(o.planet, refract);
  return f.altaz(o.ra!, o.dec!, refract);
}

const h = (hours: number) => hours * 15;

const CURATED: SkyObject[] = [
  { id: 'moon', name: 'The Moon', type: 'moon', icon: '🌔', planet: 'Moon', mag: -11, sizeArcmin: 31, wow: 10,
    fact: "The Moon is about 384,000 km away. Look for craters along the line between light and dark: that's where shadows are longest!",
    stats: { Distance: '384,400 km', Size: '3,474 km across' } },
  { id: 'jupiter', name: 'Jupiter', type: 'planet', icon: '🟠', planet: 'Jupiter', mag: -2.4, sizeArcmin: 0.75, wow: 9,
    fact: 'Jupiter is so big that 1,300 Earths could fit inside! Look for 4 tiny dots in a line next to it: those are its biggest moons.',
    stats: { Distance: '~650 million km', Size: '11× Earth', Moons: '95 known' } },
  { id: 'saturn', name: 'Saturn', type: 'planet', icon: '🪐', planet: 'Saturn', mag: 0.8, sizeArcmin: 0.3, wow: 10,
    fact: "Saturn's rings are made of billions of chunks of ice and rock.",
    stats: { Distance: '~1.4 billion km', Size: '9× Earth', Rings: '280,000 km wide' } },
  { id: 'venus', name: 'Venus', type: 'planet', icon: '⚪', planet: 'Venus', mag: -4.2, sizeArcmin: 0.4, wow: 7,
    fact: 'Venus is the hottest planet, hotter than an oven. It shows phases like the Moon.',
    stats: { Size: 'about Earth' } },
  { id: 'mars', name: 'Mars', type: 'planet', icon: '🔴', planet: 'Mars', mag: 1, sizeArcmin: 0.1, wow: 6,
    fact: 'The red planet. It is red because its dust is rusty!', stats: { Size: 'half of Earth' } },
  { id: 'mercury', name: 'Mercury', type: 'planet', icon: '🟤', planet: 'Mercury', mag: 0, sizeArcmin: 0.1, wow: 3,
    fact: 'The closest planet to the Sun. It is always low in twilight, so it is hard to catch.', stats: {} },
  { id: 'uranus', name: 'Uranus', type: 'planet', icon: '🔵', planet: 'Uranus', mag: 5.7, sizeArcmin: 0.06, wow: 4,
    fact: 'Uranus rolls around the Sun on its side. In the telescope it looks like a tiny blue-green dot.',
    stats: { Year: '84 Earth years' } },
  { id: 'neptune', name: 'Neptune', type: 'planet', icon: '🔷', planet: 'Neptune', mag: 7.8, sizeArcmin: 0.04, wow: 2,
    fact: 'The farthest planet. A very faint blue dot: a real challenge!', stats: {} },
  { id: 'M42', lp: 0.35, name: 'Orion Nebula', type: 'nebula', icon: '☁️', cat: 'M42', con: 'Orion', ra: h(5.588), dec: -5.39, mag: 4, sizeArcmin: 65, wow: 9,
    fact: 'A giant cloud of gas where new stars are being born right now! The light you see left it about 1,300 years ago.',
    stats: { Distance: '1,344 light years', Brightness: 'easy' } },
  { id: 'M45', lp: 0.15, name: 'Pleiades', type: 'cluster', icon: '✨', cat: 'M45', con: 'Taurus', ra: h(3.79), dec: 24.1, mag: 1.6, sizeArcmin: 110, wow: 9,
    fact: 'Also called the Seven Sisters. These young blue stars were born together about 100 million years ago.',
    stats: { Distance: '444 light years', Brightness: 'very easy' } },
  { id: 'M31', lp: 0.75, name: 'Andromeda Galaxy', type: 'galaxy', icon: '🌀', cat: 'M31', con: 'Andromeda', ra: h(0.712), dec: 41.27, mag: 3.4, sizeArcmin: 178, wow: 8,
    fact: "The farthest thing you can see with just your eyes! A whole galaxy of a trillion stars, 2.5 million light years away.",
    stats: { Distance: '2.5 million ly', Brightness: 'easy (fuzzy)' } },
  { id: 'M44', lp: 0.3, name: 'Beehive Cluster', type: 'cluster', icon: '🐝', cat: 'M44', con: 'Cancer', ra: h(8.67), dec: 19.67, mag: 3.7, sizeArcmin: 95, wow: 6,
    fact: 'A swarm of stars that looks like bees around a hive.', stats: { Distance: '577 light years' } },
  { id: 'dbl', lp: 0.3, name: 'Double Cluster', type: 'cluster', icon: '👯', cat: 'NGC 869/884', con: 'Perseus', ra: h(2.33), dec: 57.13, mag: 3.7, sizeArcmin: 60, wow: 7,
    fact: 'Two star clusters side by side, like twin sparkly treasure piles.', stats: { Distance: '7,500 light years' } },
  { id: 'M35', lp: 0.45, name: 'M35', type: 'cluster', icon: '✨', cat: 'M35', con: 'Gemini', ra: h(6.15), dec: 24.33, mag: 5.1, sizeArcmin: 28, wow: 5,
    fact: 'A rich cluster at the feet of the Gemini twins.', stats: { Distance: '2,800 ly' } },
  { id: 'M13', lp: 0.5, name: 'Hercules Cluster', type: 'cluster', icon: '🔮', cat: 'M13', con: 'Hercules', ra: h(16.695), dec: 36.46, mag: 5.8, sizeArcmin: 20, wow: 6,
    fact: 'A ball of hundreds of thousands of old stars.', stats: { Distance: '22,000 ly' } },
  { id: 'sirius', name: 'Sirius', type: 'star', icon: '⭐', ra: h(6.7525), dec: -16.7161, mag: -1.46, sizeArcmin: 0, wow: 7,
    fact: "The brightest star in the night sky! It twinkles in many colours when it's low.", stats: { Distance: '8.6 light years' } },
  { id: 'betelgeuse', name: 'Betelgeuse', type: 'star', icon: '🔴', ra: h(5.9195), dec: 7.4071, mag: 0.5, sizeArcmin: 0, wow: 6,
    fact: 'A red supergiant. If it replaced our Sun it would swallow Mars!', stats: { Distance: '~550 light years' } },
  { id: 'capella', name: 'Capella', type: 'star', icon: '🟡', ra: h(5.2782), dec: 45.998, mag: 0.08, sizeArcmin: 0, wow: 4,
    fact: 'Actually four stars pretending to be one!', stats: { Distance: '43 light years' } },
  { id: 'rigel', name: 'Rigel', type: 'star', icon: '🔷', ra: h(5.2423), dec: -8.2016, mag: 0.13, sizeArcmin: 0, wow: 4,
    fact: "A blue supergiant at Orion's knee, many thousands of times brighter than the Sun.", stats: { Distance: '~860 light years' } },
  { id: 'polaris', name: 'Polaris', type: 'star', icon: '🧭', ra: h(2.5303), dec: 89.2641, mag: 1.98, sizeArcmin: 0, wow: 5,
    fact: "The North Star. It barely moves all night because Earth's axis points right at it.", stats: { Distance: '~430 light years' } },
  { id: 'vega', name: 'Vega', type: 'star', icon: '💎', ra: h(18.6156), dec: 38.7837, mag: 0.03, sizeArcmin: 0, wow: 3,
    fact: 'In 12,000 years Vega will be the North Star!', stats: { Distance: '25 light years' } },
  { id: 'mizar', name: 'Mizar & Alcor', type: 'star', icon: '👀', ra: h(13.3988), dec: 54.9254, mag: 2.2, sizeArcmin: 12, wow: 4,
    fact: "A famous double star in the Big Dipper's handle: an old eyesight test.", stats: { Distance: '83 light years' } },
  { id: 'albireo', name: 'Albireo', type: 'star', icon: '🎨', ra: h(19.512), dec: 27.9597, mag: 3.1, sizeArcmin: 0.6, wow: 5,
    fact: 'A gold star and a blue star side by side. Zoom in to split them!', stats: { Distance: '~430 light years' } },
];

const MESSIER_TYPE: Record<string, ObjType> = {
  // d3-celestial messier.json types: gc/oc clusters, s/e/i galaxies, sfr/rn/pn/snr nebulae, pos = asterism/double
  oc: 'cluster', gc: 'cluster', s: 'galaxy', e: 'galaxy', i: 'galaxy', sfr: 'nebula', rn: 'nebula', pn: 'nebula', snr: 'nebula', pos: 'other',
};
const ICON: Record<ObjType, string> = { moon: '🌔', planet: '🪐', star: '⭐', cluster: '✨', nebula: '☁️', galaxy: '🌀', other: '•' };

/** Build the full pickable list. Curated entries win over catalogue duplicates. */
export function buildObjects(data: SkyData | null, ngc: SkyObject[] = []): SkyObject[] {
  const out = [...CURATED];
  const have = new Set(out.map((o) => o.cat ?? o.name));
  const names = new Set(out.map((o) => o.name.toLowerCase()));
  for (const m of data?.messier ?? []) {
    if (have.has(m.id)) continue;
    const type = MESSIER_TYPE[m.type] ?? 'other';
    out.push({ id: m.id, name: m.alt ? `${m.alt}` : m.id, cat: m.id, type, icon: ICON[type], ra: m.ra, dec: m.dec, mag: m.mag, sizeArcmin: m.sizeArcmin, wow: m.mag < 6 ? 3 : 2 });
  }
  for (const s of data?.named ?? []) {
    if (s.mag > 2.6 || names.has(s.name.toLowerCase())) continue;
    out.push({ id: `hip${s.hip}`, name: s.name, type: 'star', icon: '⭐', con: s.con, ra: s.ra, dec: s.dec, mag: s.mag, sizeArcmin: 0, wow: 2,
      fact: `A bright star in ${s.con}.` });
  }
  // the rest of the bright deep sky (OpenNGC), minus what's already in
  const cats = new Set(out.map((o) => o.cat).filter(Boolean));
  for (const o of ngc) if (!cats.has(o.cat) && !names.has(o.name.toLowerCase())) out.push(o);
  return out;
}

export const TYPE_LABEL: Record<ObjType, string> = { moon: 'Moon', planet: 'Planet', star: 'Star', cluster: 'Star cluster', nebula: 'Nebula', galaxy: 'Galaxy', other: 'Object' };

export type AlignChoice = { o: SkyObject; p: AltAz; ok: boolean; why: string };
export const MIN_APART = 40; // degrees between the two alignment targets, on the sky

/**
 * Every alignment target that is up: bright stars 20–75° up and bright planets above the lowest height,
 * brightest first, the Moon last (allowed, never the default). For the second target, the ones less
 * than MIN_APART from the first stay in the list with ok = false and the reason; the rest come
 * closest-to-90°-apart first.
 */
export function alignCandidates(objs: SkyObject[], f: SkyFrame, opts: { first?: AltAz | null; firstName?: string; skipped?: string[]; altLimit?: number; sunZone?: number } = {}): AlignChoice[] {
  const { first = null, firstName = '', skipped = [], altLimit = 10, sunZone = 45 } = opts;
  const sun = f.body('Sun');
  const sepTo = (a: AltAz, b: AltAz) => {
    const r = Math.PI / 180;
    const c = Math.sin(a.alt * r) * Math.sin(b.alt * r) + Math.cos(a.alt * r) * Math.cos(b.alt * r) * Math.cos((a.az - b.az) * r);
    return Math.acos(Math.max(-1, Math.min(1, c))) / r;
  };
  return objs
    .filter((o) => ((o.type === 'star' && o.mag < 1.6) || (o.type === 'planet' && o.mag < 1.5) || o.type === 'moon') && !skipped.includes(o.id))
    .map((o) => ({ o, p: position(o, f) }))
    .filter(({ o, p }) => (o.type === 'star' ? p.alt > 20 && p.alt < 75 : p.alt >= altLimit && p.alt < 80))
    .map(({ o, p }) => {
      const apart = first ? sepTo(first, p) : 180;
      const used = !!first && o.name === firstName;
      const nearSun = sun.alt > -18 && sepTo(sun, p) < sunZone; // the go-to would refuse it
      const ok = !used && !nearSun && apart >= MIN_APART;
      const why = used ? 'used as the first target' : nearSun ? 'too close to the Sun' : ok ? '' : `only ${Math.round(apart)}° from the first`;
      return { o, p, ok, why, apart };
    })
    .sort((a, b) =>
      Number(b.ok) - Number(a.ok) ||
      (first ? Math.abs(a.apart - 90) - Math.abs(b.apart - 90) : (a.o.type === 'moon' ? 1 : 0) - (b.o.type === 'moon' ? 1 : 0) || a.o.mag - b.o.mag),
    )
    .map(({ o, p, ok, why }) => ({ o, p, ok, why }));
}

// ---------------------------------------------------------------- optics (telescope + eyepieces live in scope.svelte.ts)
export { SCOPE, TELESCOPES, setTelescope, setEyepieces, maxUsefulMag, epChoices, widestEyepiece, afovFor, epLabel, epNumbers, type Telescope, type Eyepiece, type EpChoice } from './scope.svelte';
