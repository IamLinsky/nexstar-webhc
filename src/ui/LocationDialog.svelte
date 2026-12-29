<script lang="ts">
  import { app } from '../app/store.svelte';

  let lat = $state(String(app.site.lat));
  let lon = $state(String(app.site.lon));
  let zip = $state('');
  let busy = $state(false);
  let err = $state('');

  function use(la: number, lo: number, label: string) {
    app.settings.site = { lat: la, lon: lo, label };
    app.save();
    app.say(`Location set: ${label} (${la.toFixed(2)}°, ${lo.toFixed(2)}°)`);
    app.dialog = null;
  }

  function here() {
    err = '';
    busy = true;
    navigator.geolocation.getCurrentPosition(
      (p) => { busy = false; use(p.coords.latitude, p.coords.longitude, 'Here'); },
      (e) => { busy = false; err = `Couldn't get the location (${e.message}). Try the ZIP code.`; },
      { enableHighAccuracy: false, timeout: 15000 },
    );
  }

  async function byZip() {
    err = '';
    if (!/^\d{5}$/.test(zip.trim())) return (err = 'Enter a 5-digit US ZIP code.');
    busy = true;
    try {
      const r = await fetch(`https://api.zippopotam.us/us/${zip.trim()}`);
      if (!r.ok) throw new Error('ZIP code not found');
      const j = await r.json();
      const pl = j.places[0];
      use(Number(pl.latitude), Number(pl.longitude), `${pl['place name']}, ${pl['state abbreviation']}`);
    } catch (e) {
      err = (e as Error).message;
    } finally {
      busy = false;
    }
  }

  function manual() {
    const la = Number(lat), lo = Number(lon);
    if (!(Math.abs(la) <= 90 && Math.abs(lo) <= 180)) return (err = 'Latitude −90..90, longitude −180..180 (west is negative).');
    use(la, lo, 'Manual');
  }
</script>

<div class="overlay" role="presentation" onclick={(e) => e.target === e.currentTarget && (app.dialog = null)}>
  <div class="modal glass-solid">
    <button class="close" onclick={() => (app.dialog = null)}>✕</button>
    <h2>Where are you?</h2>
    <p class="dim">The app needs your location to know where the stars, the Moon and the Sun are. Time comes from this laptop's clock: {app.now.toLocaleString()}.</p>
    {#if app.settings.site}<p>Now: <b>{app.settings.site.label}</b> ({app.settings.site.lat.toFixed(3)}°, {app.settings.site.lon.toFixed(3)}°)</p>{/if}
    <div class="row gap">
      <button class="big go" disabled={busy} onclick={here}>📍 Use my location</button>
    </div>
    <div class="row gap">
      <input placeholder="ZIP code" bind:value={zip} size="8" onkeydown={(e) => e.key === 'Enter' && byZip()} />
      <button class="secondary" disabled={busy} onclick={byZip}>Look up ZIP</button>
    </div>
    <div class="row gap">
      <input bind:value={lat} size="9" aria-label="Latitude" /> <input bind:value={lon} size="9" aria-label="Longitude" />
      <button class="secondary" onclick={manual}>Use these numbers</button>
    </div>
    {#if err}<p class="err">{err}</p>{/if}
  </div>
</div>
