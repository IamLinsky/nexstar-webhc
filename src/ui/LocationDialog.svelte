<script lang="ts">
  // Where are you? Device location, a ZIP code, a place search (Open-Meteo geocoding), a pick on the
  // map (Leaflet + OpenStreetMap), or typed coordinates.
  import { onDestroy } from 'svelte';
  import { app } from '../app/store.svelte';
  import 'leaflet/dist/leaflet.css';

  let lat = $state(String(app.site.lat));
  let lon = $state(String(app.site.lon));
  let zip = $state('');
  let place = $state('');
  let places = $state<{ name: string; lat: number; lon: number }[]>([]);
  let busy = $state(false);
  let err = $state('');
  let showMap = $state(false);
  let mapEl: HTMLDivElement | undefined = $state();
  let picked = $state<{ lat: number; lon: number } | null>(null);
  let map: import('leaflet').Map | null = null;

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
      (e) => { busy = false; err = `Couldn't get the location (${e.message}). Try a ZIP code or a place name.`; },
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

  async function search() {
    err = '';
    places = [];
    if (place.trim().length < 2) return;
    busy = true;
    try {
      const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&format=json&name=${encodeURIComponent(place.trim())}`);
      const j = await r.json();
      places = (j.results ?? []).map((p: any) => ({ name: [p.name, p.admin1, p.country_code].filter(Boolean).join(', '), lat: p.latitude, lon: p.longitude }));
      if (!places.length) err = 'No place found with that name.';
    } catch {
      err = 'The place search is not available right now.';
    } finally {
      busy = false;
    }
  }

  async function openMap() {
    showMap = true;
    await new Promise((r) => setTimeout(r, 0)); // let the map box appear
    const L = (await import('leaflet')).default;
    const start: [number, number] = [app.site.lat, app.site.lon];
    map = L.map(mapEl!).setView(start, 9);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> contributors',
    }).addTo(map);
    const marker = L.circleMarker(start, { radius: 8, color: '#ffb547', weight: 3 }).addTo(map);
    map.on('click', (e: any) => {
      picked = { lat: e.latlng.lat, lon: e.latlng.lng };
      marker.setLatLng(e.latlng);
    });
  }
  onDestroy(() => map?.remove());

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
      <button class="big go" disabled={busy} onclick={here}>Use my location</button>
      <button class="secondary" disabled={busy} onclick={openMap}>Pick on a map</button>
    </div>
    <div class="row gap">
      <input placeholder="Town or city" bind:value={place} size="20" onkeydown={(e) => e.key === 'Enter' && search()} />
      <button class="secondary" disabled={busy} onclick={search}>Search</button>
      <input placeholder="ZIP code" bind:value={zip} size="8" onkeydown={(e) => e.key === 'Enter' && byZip()} />
      <button class="secondary" disabled={busy} onclick={byZip}>Look up ZIP</button>
    </div>
    {#if places.length}
      <div class="places">
        {#each places as p (p.name + p.lat)}
          <button class="secondary" onclick={() => use(p.lat, p.lon, p.name)}>{p.name}</button>
        {/each}
      </div>
    {/if}
    {#if showMap}
      <div class="pickmap" bind:this={mapEl}></div>
      <div class="row gap">
        <span class="dim small">{picked ? `${picked.lat.toFixed(3)}°, ${picked.lon.toFixed(3)}°` : 'Click the map where you are.'}</span>
        <button class="go secondary" disabled={!picked} onclick={() => picked && use(picked.lat, picked.lon, 'Picked on the map')}>Use this spot</button>
      </div>
    {/if}
    <div class="row gap">
      <input bind:value={lat} size="9" aria-label="Latitude" /> <input bind:value={lon} size="9" aria-label="Longitude" />
      <button class="secondary" onclick={manual}>Use these numbers</button>
    </div>
    {#if err}<p class="err">{err}</p>{/if}
    <p class="dim small">Place search: Open-Meteo. Map: OpenStreetMap.</p>
  </div>
</div>
