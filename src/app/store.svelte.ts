// App-wide state shared by the components (Svelte 5 runes).
import { loadSkyData, type SkyData } from '../catalog/data';
import { EYEPIECES, buildObjects, position, setTelescope, type SkyObject } from '../catalog/objects';
import type { Sample } from '../astro/pointing';
import type { Site } from '../astro/sky';
import { mount, type Target } from '../mount/controller.svelte';
import { loadAlignment, loadSettings, saveAlignment, saveSettings, type Settings } from './settings';

/** Start with the widest eyepiece in the list, whatever it is (no hard-coded 21 mm). */
function withEyepiece(s: Settings): Settings {
  if (!EYEPIECES.includes(s.eyepiece)) s.eyepiece = Math.max(...EYEPIECES);
  return s;
}

export const DEFAULT_SITE: Site = { lat: 40.0, lon: -75.2, label: 'Philadelphia (default)' };

class Store {
  settings = $state<Settings>(withEyepiece(loadSettings()));
  now = $state(new Date());
  // raw: large, replaced as a whole, never mutated (no need for deep proxies)
  data = $state.raw<SkyData | null>(null);
  dataError = $state('');
  objects = $state.raw<SkyObject[]>(buildObjects(null));
  selected = $state.raw<SkyObject | null>(null);
  panel = $state<'info' | 'drive' | 'setup'>('info');
  follow = $state<'free' | 'scope'>('scope');
  night = $state(false);
  dialog = $state<null | 'connect' | 'location'>(null);
  toast = $state<{ text: string; kind: string; id: number } | null>(null);
  countdown = $state<{ n: number; label: string; go: () => void } | null>(null);
  align = $state<{ step: 'home' | 'star' | 'done'; stars: Sample[]; target: { o: SkyObject } | null; skipped?: string[] } | null>(null);
  /** Set by the app shell: fly the sky map to an object (and switch to Free). */
  showOnMap: (o: SkyObject) => void = () => {};
  /** The usable alignment targets, for the diamonds on the map (written by the alignment card). */
  alignTargets = $state.raw<SkyObject[]>([]);
  /** Map centre, written by the sky view (for "Point telescope here" in Free mode). */
  mapCentre = $state({ az: 180, alt: 45 });

  get site(): Site {
    return this.settings.site ?? DEFAULT_SITE;
  }

  save() {
    saveSettings($state.snapshot(this.settings) as Settings);
    setTelescope(this.settings.telescope);
    mount.site = this.site;
    mount.altLimit = this.settings.altLimit;
    mount.trackMode = this.settings.trackMode;
  }

  say(text: string, kind: 'info' | 'warn' | 'error' = 'info') {
    const id = Math.random();
    this.toast = { text, kind, id };
    setTimeout(() => {
      if (this.toast?.id === id) this.toast = null;
    }, kind === 'error' ? 9000 : 4000);
  }

  /** Run `go` after the countdown overlay (Cancel and STOP abort it). */
  withCountdown(label: string, go: () => void) {
    const n = Math.max(0, Math.round(this.settings.countdown));
    if (n === 0) return go();
    this.countdown = { n, label, go };
    const tick = () => {
      if (!this.countdown || this.countdown.go !== go) return;
      if (this.countdown.n <= 1) {
        this.countdown = null;
        go();
      } else {
        this.countdown = { ...this.countdown, n: this.countdown.n - 1 };
        setTimeout(tick, 1000);
      }
    };
    setTimeout(tick, 1000);
  }

  cancelCountdown() {
    this.countdown = null;
  }

  targetFor(o: SkyObject): Target {
    return { name: o.name, id: o.id, at: (f) => position(o, f, true) };
  }

  saveAlignmentNow() {
    const enc = mount.enc;
    if (!enc || !mount.model.stars.length) return;
    saveAlignment({ stars: $state.snapshot(mount.model.stars) as Sample[], enc: { ...enc }, savedAt: Date.now() });
  }
}

export const app = new Store();

export function boot() {
  app.save(); // push settings into the mount controller
  mount.onEvent = (msg, kind) => app.say(msg, kind);
  setInterval(() => (app.now = new Date()), 1000);
  loadSkyData()
    .then((d) => {
      app.data = d;
      app.objects = buildObjects(d);
    })
    .catch((e) => (app.dataError = `Star data could not be loaded (${e.message}). Check the internet connection.`));
}

export { loadAlignment };
