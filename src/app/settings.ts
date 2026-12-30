// Settings and the last alignment, kept in localStorage under a prefixed, versioned key
// (every project on iamlinsky.github.io shares one origin).
import type { Site } from '../astro/sky';
import type { Sample } from '../astro/pointing';
import { DEFAULT_EYEPIECES, type Eyepiece } from '../catalog/scope.svelte';

export type SkyDark = 'auto' | 'city' | 'suburb' | 'country' | 'dark';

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
  sky: SkyDark; // how dark the sky is: 'auto' = from the light-pollution atlas at the location
  showLines: boolean;
  showNames: boolean;
  trackMode: 'goto' | 'rate'; // rate = experimental variable-rate commands
  topSpeed: number; // joystick max rate 1..9
  autoResume: boolean; // after driving, follow the new spot again if it was tracking before
  pirateKey: string; // Pirate Weather API key, kept in this browser only
  wrapLimit: number; // degrees either way from home the cable may wind
};

export const DEFAULTS: Settings = {
  v: 1,
  site: null,
  altLimit: 10,
  countdown: 3,
  telescope: 'nexstar102gt',
  eyepiece: 0, // 0 = not chosen yet: the widest eyepiece in the list is used
  eyepieces: DEFAULT_EYEPIECES,
  sky: 'auto',
  showLines: true,
  showNames: true,
  trackMode: 'goto',
  topSpeed: 7,
  autoResume: false,
  pirateKey: '',
  wrapLimit: 270,
};

export function loadSettings(): Settings {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && s.v === 1) {
      // Settings saved before "Automatic" sky darkness existed (no pirateKey yet) only had the old
      // default: switch those to Automatic once.
      if (!('pirateKey' in s) && s.sky === 'suburb') s.sky = 'auto';
      return { ...DEFAULTS, ...s };
    }
  } catch {
    /* corrupt: fall back to defaults */
  }
  return { ...DEFAULTS };
}

export function saveSettings(s: Settings) {
  localStorage.setItem(KEY, JSON.stringify(s));
}

/** The alignment is only reusable while the mount stays powered and untouched. */
export type SavedAlignment = { stars: Sample[]; enc: { az: number; alt: number }; savedAt: number; azTurn?: number };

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
