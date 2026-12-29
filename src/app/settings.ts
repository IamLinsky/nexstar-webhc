// Settings and the last alignment, kept in localStorage under a prefixed, versioned key
// (every project on iamlinsky.github.io shares one origin).
import type { Site } from '../astro/sky';
import type { Sample } from '../astro/pointing';
import { DEFAULT_EYEPIECES, type Eyepiece } from '../catalog/scope.svelte';

export type SkyDark = 'city' | 'suburb' | 'country' | 'dark';

const KEY = 'nexstar-webhc:settings';
const ALIGN_KEY = 'nexstar-webhc:alignment';

export type Settings = {
  v: 1;
  site: Site | null;
  altLimit: number; // lowest altitude for go-to, degrees
  countdown: number; // seconds before an automatic move
  telescope: string; // TELESCOPES id
  eyepiece: number; // focal length in mm of the eyepiece that's in
  eyepieces: Eyepiece[]; // the ones on hand (Setup can remove and add)
  sky: SkyDark; // how dark the sky is (manual until a light-pollution source is chosen)
  showLines: boolean;
  showNames: boolean;
  trackMode: 'goto' | 'rate'; // rate = experimental variable-rate commands
  topSpeed: number; // joystick max rate 1..9
};

export const DEFAULTS: Settings = {
  v: 1,
  site: null,
  altLimit: 10,
  countdown: 3,
  telescope: 'nexstar102gt',
  eyepiece: 0, // 0 = not chosen yet: the widest eyepiece in the list is used
  eyepieces: DEFAULT_EYEPIECES,
  sky: 'suburb',
  showLines: true,
  showNames: true,
  trackMode: 'goto',
  topSpeed: 7,
};

export function loadSettings(): Settings {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && s.v === 1) return { ...DEFAULTS, ...s };
  } catch {
    /* corrupt: fall back to defaults */
  }
  return { ...DEFAULTS };
}

export function saveSettings(s: Settings) {
  localStorage.setItem(KEY, JSON.stringify(s));
}

/** The alignment is only reusable while the mount stays powered and untouched. */
export type SavedAlignment = { stars: Sample[]; enc: { az: number; alt: number }; savedAt: number };

export function loadAlignment(): SavedAlignment | null {
  try {
    return JSON.parse(localStorage.getItem(ALIGN_KEY) || 'null');
  } catch {
    return null;
  }
}
export function saveAlignment(a: SavedAlignment | null) {
  if (a) localStorage.setItem(ALIGN_KEY, JSON.stringify(a));
  else localStorage.removeItem(ALIGN_KEY);
}
