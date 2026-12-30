<script lang="ts">
  // The cloud forecast drop-down: a sentence and the next 8 hours (Pirate Weather).
  import { app } from '../app/store.svelte';
  import { fmtHour, weather } from '../app/weather.svelte';

  let { onSetup }: { onSetup: () => void } = $props();
  const short = (t: number) => fmtHour(t).replace(/\s?(AM|PM)/i, (m) => m.trim()[0].toLowerCase());
</script>

<h4>Clouds</h4>
{#if !weather.key}
  <div class="note">Add a free Pirate Weather API key in Setup to see the cloud forecast.</div>
  <button onclick={onSetup}>Open Setup</button>
{:else if weather.err}
  <div class="note"><span class="err">Forecast unavailable: {weather.err}.</span></div>
  <button onclick={() => weather.load(true)}>Try again</button>
{:else if weather.f}
  <div class="note wx-sum">{weather.f.summary}</div>
  <div class="wx-hours">
    {#each weather.next() as h (h.t)}
      <div class="wx-h" title="{fmtHour(h.t)}: {Math.round(h.cloud * 100)}% clouds{h.precip >= 0.3 ? `, ${Math.round(h.precip * 100)}% rain/snow` : ''}">
        <div class="wx-bar"><div style="height:{Math.max(4, h.cloud * 100)}%" class:wet={h.precip >= 0.3}></div></div>
        <div class="wx-t">{short(h.t)}</div>
      </div>
    {/each}
  </div>
  <div class="note">Bar height = cloud cover; blue = rain or snow likely. For {app.site.label ?? 'your location'}, from Pirate Weather.</div>
{:else}
  <div class="note">Loading the forecast…</div>
{/if}
