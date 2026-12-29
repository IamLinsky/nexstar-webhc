<script lang="ts">
  // Clouds now and over the next 8 hours (Pirate Weather). Without a key it says where to add one.
  import { onMount } from 'svelte';
  import { app } from '../app/store.svelte';
  import { envKey, forecast, type Forecast } from '../catalog/weather';

  let f = $state.raw<Forecast | null>(null);
  let err = $state('');
  const key = $derived(app.settings.pirateKey || envKey());
  const fmt = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric' });

  async function load(force = false) {
    if (!key) return;
    try {
      f = await forecast(key, app.site.lat, app.site.lon, fmt, force);
      err = '';
    } catch (e) {
      err = (e as Error).message;
    }
  }
  onMount(() => {
    const t = setInterval(() => load(), 10 * 60 * 1000); // the cache keeps it to one call per 30 min
    return () => clearInterval(t);
  });
  $effect(() => {
    void [key, app.site.lat, app.site.lon];
    load();
  });
  const next = $derived(f ? f.hours.filter((h) => h.t > Date.now() - 30 * 60e3).slice(0, 8) : []);
</script>

{#if !key}
  <button class="weather dim small" onclick={() => (app.panel = 'setup')}>Cloud forecast: add a free Pirate Weather API key in Setup.</button>
{:else if err}
  <div class="weather small"><span class="err">Cloud forecast unavailable: {err}.</span> <button class="secondary sm" onclick={() => load(true)}>Retry</button></div>
{:else if f}
  <div class="weather" title="Cloud cover per hour (Pirate Weather)">
    <div class="small">{f.summary}</div>
    <div class="wx-hours">
      {#each next as h (h.t)}
        <div class="wx-h" title="{fmt(h.t)}: {Math.round(h.cloud * 100)}% clouds{h.precip >= 0.3 ? `, ${Math.round(h.precip * 100)}% rain/snow` : ''}">
          <div class="wx-bar"><div style="height:{Math.max(4, h.cloud * 100)}%" class:wet={h.precip >= 0.3}></div></div>
          <div class="wx-t">{fmt(h.t).replace(/\s?(AM|PM)/i, (m) => m.trim()[0].toLowerCase())}</div>
        </div>
      {/each}
    </div>
  </div>
{:else}
  <div class="weather dim small">Loading the cloud forecast…</div>
{/if}
