// Which eyepiece suits an object, and how well it shows tonight (sky darkness and the Moon).
import type { SkyFrame } from '../astro/sky';
import { sep } from '../astro/vec';
import { position, type SkyObject } from './objects';
import { epChoices, epNumbers } from './scope.svelte';

// ---------------------------------------------------------------- best eyepiece
export type Advice = { f: number; zoom: boolean; why: string } | null;

/** Only ever names a focal length that is on the list. null when the list is empty. */
export function eyepieceFor(o: SkyObject): Advice {
  const choices = epChoices();
  if (!choices.length) return null;
  const zoom = choices.some((c) => c.zoom);
  // prefer the zoom's click-stops (sharper than the old Huygens at the same power)
  const stops = (zoom ? choices.filter((c) => c.zoom) : choices).map((c) => c.f);
  const shortest = stops[0], widest = stops.at(-1)!; // for points (stars, planets), the zoom's ends
  if (o.type === 'star' && o.sizeArcmin === 0)
    return { f: widest, zoom, why: `Stars are points at any power.${zoom ? ' Start wide to find it, then zoom in.' : ''}` };
  if (o.type === 'planet')
    return { f: shortest, zoom, why: `Small and bright: ${zoom ? 'zoom all the way in to' : 'use'} ${shortest} mm${o.id === 'saturn' ? ' to see the rings' : ''}.` };
  // Extended objects: any eyepiece on the list can be the right one (a wide one may be the only one
  // that fits). Of those where the whole object fits, the one it fills closest to 55%; if none, the
  // widest view of all.
  const all = choices.map((c) => c.f);
  const fill = (f: number) => o.sizeArcmin / 60 / epNumbers(f).tfov;
  const isZoom = (f: number) => choices.find((c) => c.f === f)?.zoom ?? false;
  const fitting = all.filter((f) => fill(f) <= 1);
  if (!fitting.length) {
    const w = all.reduce((a, b) => (epNumbers(b).tfov > epNumbers(a).tfov ? b : a));
    return { f: w, zoom: isZoom(w), why: `Too big to fit, even at ${w} mm: look around to see more.` };
  }
  const f = fitting.reduce((a, b) => (Math.abs(fill(b) - 0.55) < Math.abs(fill(a) - 0.55) ? b : a));
  return { f, zoom: isZoom(f), why: `The whole thing fits at ${f} mm.` };
}

// ---------------------------------------------------------------- sky darkness and the Moon
export const SKY_LEVELS = {
  city: { name: 'City sky', bortle: 7, pen: 0.7 },
  suburb: { name: 'Suburban sky', bortle: 5, pen: 0.45 },
  country: { name: 'Country sky', bortle: 3, pen: 0.2 },
  dark: { name: 'Very dark sky', bortle: 1, pen: 0.05 },
} as const;
export type SkyKey = keyof typeof SKY_LEVELS;
/** The sky in use: a name and the penalty for faint objects (from the atlas, or the manual setting). */
export type SkyNow = { name: string; pen: number; detail?: string };

/**
 * How much city light and moonlight wash an object out: 0 = not at all (Moon, planets, stars),
 * 1 = very sensitive (large faint galaxies). Curated objects set it by hand; others are estimated
 * from brightness, size and type.
 */
export function sensitivity(o: SkyObject): number {
  if (o.lp !== undefined) return o.lp;
  if (o.type === 'moon' || o.type === 'planet' || o.type === 'star') return 0;
  const base = (o.mag - 4) / 5 + (o.type === 'galaxy' ? 0.3 : o.type === 'nebula' ? 0.15 : 0) + Math.min(0.2, o.sizeArcmin / 300);
  return Math.max(0.1, Math.min(1, base));
}

export type Seeing = { score: number; loss: number; why: string };

/** Score = wow × (1 − sensitivity × sky penalty). The penalty is sky darkness plus the Moon. */
export function seeing(o: SkyObject, f: SkyFrame, sky: SkyNow): Seeing {
  const moon = f.body('Moon');
  const moonUp = moon.alt > 0 ? moon.illum ?? 0 : 0;
  const p = position(o, f);
  const near = o.type !== 'moon' && moonUp ? Math.max(0, 1 - sep(p, moon) / 35) : 0;
  const pen = Math.min(1, sky.pen + 0.2 * moonUp + 0.5 * near * moonUp);
  const loss = sensitivity(o) * pen;
  let why = '';
  if (loss > 0.6) why = near > 0.3 ? 'Moon too close tonight' : "Too faint with tonight's sky";
  else if (loss > 0.35) why = near > 0.3 ? 'Moonlight makes it harder' : 'Faint from here';
  return { score: o.wow * (1 - loss), loss, why };
}
