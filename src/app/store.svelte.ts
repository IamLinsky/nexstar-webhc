// App-wide state shared by the components (Svelte 5 runes).
import { loadSkyData, type SkyData } from '../catalog/data';
import { SKY_LEVELS, type SkyNow } from '../catalog/advisor';
import { lpAt, type LpReading } from '../catalog/lightpollution';
import { loadOpenNGC } from '../catalog/openngc';
import { buildObjects, epChoices, position, setEyepieces, setTelescope, type SkyObject } from '../catalog/objects';
import type { Sample } from '../astro/pointing';
import type { Site } from '../astro/sky';
import { mount, type Target } from '../mount/controller.svelte';
import { loadAlignment, loadSettings, saveAlignment, saveSettings, type Settings } from './settings';

/** Start with the widest eyepiece in the list, whatever it is (no hard-coded 21 mm). */
function withEyepiece(s: Settings): Settings {
  const fs = epChoices(s.eyepieces).map((c) => c.f);
  if (fs.length && !fs.includes(s.eyepiece)) s.eyepiece = Math.max(...fs);
  return s;
}

export const DEFAULT_SITE: Site = { lat: 33.749, lon: -84.388, label: 'Atlanta, GA (default)' };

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
  countdown = $state.raw<{ n: number; label: string; go: () => void; target?: Target } | null>(null);
  /** After a STOP: one button to carry on (the stopped go-to again, or following the same thing again). */
  resume = $state.raw<{ t: Target; goto: boolean } | null>(null);
  align = $state<{ step: 'where' | 'home' | 'star' | 'done'; stars: Sample[]; target: { o: SkyObject } | null; skipped?: string[] } | null>(null);
  /** Set by the app shell: fly the sky map to an object (and switch to Free). */
  showOnMap: (o: SkyObject) => void = () => {};
  /** The usable alignment targets, for the diamonds on the map (written by the alignment card). */
  alignTargets = $state.raw<SkyObject[]>([]);
  /** Map centre, written by the sky view (for "Point telescope here" in Free mode). */
  mapCentre = $state({ az: 180, alt: 45 });

  /** Light pollution at the location, from the atlas (null until read, or if it can't be). */
  lp = $state.raw<LpReading | null>(null);
  lpError = $state('');
  /** The sky darkness in use: the atlas reading when Setup says Automatic, else the manual choice. */
  get sky(): SkyNow {
    const k = this.settings.sky;
    if (k !== 'auto') return { name: SKY_LEVELS[k].name, pen: SKY_LEVELS[k].pen };
    if (this.lp) return { name: this.lp.name, pen: this.lp.pen, detail: `${this.lp.sqm.toFixed(1)} mag/arcsec², from the light-pollution atlas` };
    return { name: SKY_LEVELS.suburb.name, pen: SKY_LEVELS.suburb.pen, detail: 'assumed until the atlas is read' };
  }
  private lpFor = '';
  /** Read the atlas for the current location (once per location). */
  async readLp() {
    const s = this.site, key = `${s.lat.toFixed(3)},${s.lon.toFixed(3)}`;
    if (key === this.lpFor) return;
    this.lpFor = key;
    try {
      this.lp = await lpAt(s.lat, s.lon);
      this.lpError = '';
    } catch (e) {
      this.lp = null;
      this.lpError = (e as Error).message;
    }
  }

  get site(): Site {
    return this.settings.site ?? DEFAULT_SITE;
  }

  save() {
    withEyepiece(this.settings); // the eyepiece that's in must still be on the list
    saveSettings($state.snapshot(this.settings) as Settings);
    setTelescope(this.settings.telescope);
    setEyepieces($state.snapshot(this.settings.eyepieces));
    mount.site = this.site;
    mount.altLimit = this.settings.altLimit;
    mount.trackMode = this.settings.trackMode;
    mount.wrapLimit = this.settings.wrapLimit;
    this.readLp();
  }

  say(text: string, kind: 'info' | 'warn' | 'error' = 'info') {
    const id = Math.random();
    this.toast = { text, kind, id };
    setTimeout(() => {
      if (this.toast?.id === id) this.toast = null;
    }, kind === 'error' ? 9000 : 4000);
  }

  /** Run `go` after the countdown overlay (Cancel and STOP abort it). */
  withCountdown(label: string, go: () => void, target?: Target) {
    this.resume = null;
    const n = Math.max(0, Math.round(this.settings.countdown));
    if (n === 0) return go();
    this.countdown = { n, label, go, target };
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

  /** A go-to that would take the cable past the wrap limit: waiting for Unwrap / Continue. */
  wrapAsk = $state.raw<{ t: Target; after: number; afterLong: number; onArrive?: () => void; tracking?: boolean } | null>(null);

  /**
   * Every automatic move goes through here: the cable-wrap check, then the countdown, then the go-to.
   * If the short way would wind the cable past the limit, ask first (Unwrap goes the long way round).
   */
  goTo(t: Target, onArrive?: () => void, opts: { unwrap?: boolean; skipWrapCheck?: boolean } = {}) {
    const plan = mount.wrapPlan(t);
    if (!opts.unwrap && !opts.skipWrapCheck && plan && Math.abs(plan.after) > this.settings.wrapLimit) {
      this.wrapAsk = { t, after: plan.after, afterLong: plan.afterLong, onArrive };
      return;
    }
    this.withCountdown(`Going to ${t.name}`, async () => {
      if (await mount.goto(t, { unwrap: opts.unwrap })) onArrive ? onArrive() : this.say(`Arrived at ${t.name}.`);
    }, t);
  }

  targetFor(o: SkyObject): Target {
    return { name: o.name, id: o.id, at: (f) => position(o, f, true) };
  }

  saveAlignmentNow() {
    const enc = mount.enc;
    if (!enc || !mount.model.stars.length) return;
    saveAlignment({ stars: $state.snapshot(mount.model.stars) as Sample[], enc: { ...enc }, savedAt: Date.now(), azTurn: mount.azTurn });
  }
}

export const app = new Store();

export function boot() {
  app.save(); // push settings into the mount controller
  mount.onEvent = (msg, kind) => app.say(msg, kind);
  // tracking wound the cable to the limit: offer to unwrap and carry on following it
  mount.onWrapLimit = (t) => {
    const plan = mount.wrapPlan(t);
    app.wrapAsk = { t, after: mount.azTurn, afterLong: plan?.afterLong ?? 0, tracking: true };
  };
  // after driving: back to tracking (the nudged spot) if that's switched on, else offer it on the card
  mount.onDriveEnd = (prev) => {
    if (!prev || !mount.connected) return;
    if (app.settings.autoResume) {
      mount.trackHere(prev.name);
      app.say(`Tracking again: ${prev.name}.`);
    } else if (!app.align) app.resume = { t: prev, goto: false }; // the alignment card has its own steps
  };
  setInterval(() => (app.now = new Date()), 1000);
  loadSkyData()
    .then(async (d) => {
      app.data = d;
      app.objects = buildObjects(d);
      // then the larger deep-sky catalogue, for search (the app works without it)
      try {
        app.objects = buildObjects(d, await loadOpenNGC());
      } catch {
        /* offline: Messier and named stars only */
      }
    })
    .catch((e) => (app.dataError = `Star data could not be loaded (${e.message}). Check the internet connection.`));
  autoConnect();
  (navigator as any).serial?.addEventListener('connect', () => autoConnect());
}

/**
 * Reconnect to the adapter used before, without the port picker: on load, and when it is plugged in.
 * Quiet when it doesn't work (telescope off, cable out): the Connect button is still there.
 */
export async function autoConnect() {
  const serial = (navigator as any).serial;
  if (!serial || mount.status !== 'none') return;
  const ports: any[] = (await serial.getPorts()).filter((p: any) => {
    const i = p.getInfo?.() ?? {};
    return i.usbVendorId === 0x0403 && i.usbProductId === 0x6001;
  });
  if (ports.length !== 1) return; // none, or more than one: let the user pick
  try {
    await mount.connectAux(ports[0]);
    app.say(`Reconnected: both motors answered (AZM v${mount.versions.az}, ALT v${mount.versions.alt}).`);
    if (!mount.model.stars.length && !app.align) app.align = { step: 'where', stars: [], target: null, skipped: [] };
  } catch {
    /* telescope off or not plugged into the mount: stay quiet */
  }
}

export { loadAlignment };
