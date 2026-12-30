<script lang="ts">
  // The next move would wind the cable past the limit: unwind on the way (the long way round) or go anyway.
  import { app } from '../app/store.svelte';
  import { mount } from '../mount/controller.svelte';

  const w = $derived(app.wrapAsk!);
  const dir = (x: number) => (x > 0 ? 'clockwise' : 'anticlockwise');
  const deg = (x: number) => `${Math.round(Math.abs(x))}°`;

  function unwrap() {
    const { t, onArrive } = w;
    app.wrapAsk = null;
    app.goTo(t, onArrive, { unwrap: true });
  }
  function carryOn() {
    const { t, onArrive, tracking } = w;
    app.wrapAsk = null;
    if (tracking) {
      mount.wrapAllowance = Math.abs(mount.azTurn) + 45; // ask again after another 45°
      mount.startTracking(t);
    }
    else app.goTo(t, onArrive, { skipWrapCheck: true });
  }
</script>

<div class="overlay" role="presentation">
  <div class="modal glass-solid wrapbox">
    <h2>Cable wrap</h2>
    {#if w.tracking}
      <p>Following <b>{w.t.name}</b> has wound the cable {deg(w.after)} {dir(w.after)} from home, past the {app.settings.wrapLimit}° limit, so tracking stopped.</p>
    {:else}
      <p>Going to <b>{w.t.name}</b> the short way would wind the cable {deg(w.after)} {dir(w.after)} from home, past the {app.settings.wrapLimit}° limit.</p>
    {/if}
    <p class="dim small"><b>Unwrap</b> turns the other way round to {w.t.name} so the cable unwinds ({deg(w.afterLong)} {dir(w.afterLong)} after the move). It takes longer.</p>
    <div class="row gap">
      <button class="big go" onclick={unwrap}>Unwrap</button>
      <button class="big secondary" onclick={carryOn}>{w.tracking ? 'Keep tracking' : 'Continue'}</button>
      <button class="secondary" onclick={() => (app.wrapAsk = null)}>Cancel</button>
    </div>
  </div>
</div>
