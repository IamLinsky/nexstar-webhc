// The cloud forecast, shared by the toolbar chip and its drop-down. Refreshed every 10 minutes;
// the cache in weather.ts keeps it to one Pirate Weather call per 30 minutes.
import { app } from './store.svelte';
import { envKey, forecast, type Forecast } from '../catalog/weather';

export const fmtHour = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric' });

class WeatherStore {
  f = $state.raw<Forecast | null>(null);
  err = $state('');
  get key() {
    return app.settings.pirateKey || envKey();
  }
  private timer: ReturnType<typeof setInterval> | null = null;

  async load(force = false) {
    if (!this.key) return;
    try {
      this.f = await forecast(this.key, app.site.lat, app.site.lon, fmtHour, force);
      this.err = '';
    } catch (e) {
      this.err = (e as Error).message;
    }
  }
  start() {
    this.load();
    this.timer ??= setInterval(() => this.load(), 10 * 60 * 1000);
  }
  /** The hours from now on, for the bar chart. */
  next(n = 8) {
    return this.f ? this.f.hours.filter((h) => h.t > Date.now() - 30 * 60e3).slice(0, n) : [];
  }
}

export const weather = new WeatherStore();
