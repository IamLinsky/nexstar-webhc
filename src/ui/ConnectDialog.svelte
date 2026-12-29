<script lang="ts">
  import { app } from '../app/store.svelte';
  import { mount } from '../mount/controller.svelte';
  import { FTDI_FILTER } from '../mount/auxmount';

  const hasSerial = 'serial' in navigator;
  let busy = $state(false);
  let err = $state('');
  let known = $state<any[]>([]);
  $effect(() => {
    if (hasSerial) (navigator as any).serial.getPorts().then((p: any[]) => (known = p));
  });

  async function connect(port?: any) {
    err = '';
    busy = true;
    try {
      port ??= await (navigator as any).serial.requestPort({ filters: FTDI_FILTER });
      await mount.connectAux(port);
      app.say(`Both motors answered (AZM v${mount.versions.az}, ALT v${mount.versions.alt}).`);
      app.dialog = null;
      if (!mount.model.stars.length) app.align = { step: 'where', stars: [], target: null, skipped: [] };
    } catch (e) {
      const m = (e as Error).message || String(e);
      err = /No port selected|cancel/i.test(m) ? '' : m;
    } finally {
      busy = false;
    }
  }
  async function practice() {
    await mount.connectSim();
    app.say('Practice mode: a simulated telescope. Nothing real moves.');
    app.dialog = null;
  }
</script>

<div class="overlay" role="presentation" onclick={(e) => e.target === e.currentTarget && (app.dialog = null)}>
  <div class="modal glass-solid">
    <button class="close" onclick={() => (app.dialog = null)}>✕</button>
    <h2>Connect the telescope</h2>
    {#if mount.connected}
      <p>Connected: <b>{mount.status === 'aux' ? `telescope (AZM v${mount.versions.az}, ALT v${mount.versions.alt})` : 'practice mode'}</b>.</p>
      <button class="secondary" onclick={async () => { await mount.disconnect(); app.say('Disconnected.'); }}>Disconnect</button>
    {:else}
      {#if !hasSerial}
        <p class="err">This browser can't talk to the telescope. Use Chrome or Edge on a laptop.</p>
      {:else}
        <ol class="checklist">
          <li>Plug the cable into the telescope's hand-controller socket and the laptop.</li>
          <li>Switch the telescope on.</li>
          <li>Press <b>Connect</b> and pick <i>FT232R USB UART</i>.</li>
        </ol>
        <div class="row gap">
          <button class="big go" disabled={busy} onclick={() => connect()}>{busy ? 'Connecting…' : 'Connect'}</button>
          {#each known as p, i (i)}
            <button class="secondary" disabled={busy} onclick={() => connect(p)}>Use the adapter from last time</button>
          {/each}
        </div>
      {/if}
      {#if err}<p class="err">{err}</p>{/if}
      <hr />
      <p class="dim">No telescope? Try it with a pretend one.</p>
      <button class="secondary" onclick={practice}>Practice mode</button>
    {/if}
  </div>
</div>
