<script lang="ts">
  import { app } from '../app/store.svelte';
  import { mount } from '../mount/controller.svelte';
  import { checkGoto } from '../app/safety';
  import { SkyFrame } from '../astro/sky';
  import { compass } from '../astro/vec';
  import { azOffset } from '../astro/pointing';
  import { SCOPE, TELESCOPES, TYPE_LABEL, epNumbers, position } from '../catalog/objects';
  import Joystick from './Joystick.svelte';

  const tick = $derived(app.now.getTime());
  const sel = $derived(app.selected);
  const selPos = $derived.by(() => {
    void tick;
    return sel ? position(sel, new SkyFrame(new Date(), app.site), true) : null;
  });
  const gotoCheck = $derived.by(() => {
    void tick;
    if (!sel || !selPos) return { ok: false, why: '' };
    if (!mount.connected) return { ok: false, why: 'Connect the telescope (or Practice) first.' };
    if (!mount.model.stars.length) return { ok: false, why: 'Align the telescope first (Align, in the toolbar).' };
    if (mount.slewing) return { ok: false, why: `Going to ${mount.slewing}…` };
    return checkGoto({ frame: new SkyFrame(new Date(), app.site), model: mount.model, enc: mount.enc, target: selPos, altLimit: app.settings.altLimit, practice: mount.status === 'sim' });
  });

  function goto() {
    const o = sel;
    if (!o || !gotoCheck.ok) return;
    app.withCountdown(`Going to ${o.name}`, async () => {
      if (await mount.goto(app.targetFor(o))) app.say(`Arrived at ${o.name}.`);
    });
  }

  let rateResult = $state('');
  async function testRate() {
    rateResult = 'Testing… (AZM turns about 4°)';
    rateResult = await mount.testRateCommand();
  }
  const speedWord = (v: number) => (v <= 3 ? 'slow' : v <= 6 ? 'medium' : 'fast');
  const SPEED_HINT: Record<string, string> = { slow: 'For centring in the eyepiece.', medium: 'For the red-dot finder.', fast: 'For big moves across the sky.' };
  function setSpeed(v: number) {
    app.settings.topSpeed = v;
    app.save();
  }
  const sky = $derived(mount.scopeSky);
</script>

<aside id="right" class="glass">
  <nav class="tabs">
    <button class:on={app.panel === 'info'} onclick={() => (app.panel = 'info')}>ℹ️ Info</button>
    <button class:on={app.panel === 'drive'} onclick={() => (app.panel = 'drive')}>🕹️ Drive</button>
    <button class:on={app.panel === 'setup'} onclick={() => (app.panel = 'setup')}>⚙️ Setup</button>
  </nav>

  <section class="panel" class:on={app.panel === 'info'}>
    {#if sel}
      <div class="obj-head">
        <div class="obj-icon">{sel.icon}</div>
        <div><h2>{sel.name}</h2><div class="dim">{TYPE_LABEL[sel.type]}{sel.cat && sel.cat !== sel.name ? ` · ${sel.cat}` : ''}{sel.con ? ` · in ${sel.con}` : ''}</div></div>
      </div>
      {#if sel.fact}<p class="fact">{sel.fact}</p>{/if}
      <div class="stats">
        {#each Object.entries(sel.stats ?? {}) as [k, v] (k)}
          <div class="stat"><div class="k">{k}</div><div class="v">{v}</div></div>
        {/each}
        {#if selPos}
          <div class="stat"><div class="k">Where</div><div class="v">{Math.round(selPos.alt)}° up · {compass(selPos.az)}</div></div>
        {/if}
        {#if sel.mag < 30}<div class="stat"><div class="k">Brightness</div><div class="v">mag {sel.mag.toFixed(1)}</div></div>{/if}
      </div>
      {#if selPos}<div class="exact">Altitude {selPos.alt.toFixed(1)}° · Azimuth {selPos.az.toFixed(1)}°{sel.mag < 30 ? ` · Magnitude ${sel.mag.toFixed(1)}` : ''}{sel.cat ? ` · ${sel.cat}` : ''}</div>{/if}
      {#if gotoCheck.why}<div class="visibility" class:bad={!gotoCheck.ok}>{gotoCheck.why}</div>{/if}
      <div class="actions">
        <button class="big go" disabled={!gotoCheck.ok} onclick={goto}>Go to it</button>
      </div>
    {:else}
      <p class="dim">Pick something from the list or tap it on the map.</p>
    {/if}
  </section>

  <section class="panel" class:on={app.panel === 'drive'}>
    <h2>Drive the telescope</h2>
    <Joystick />
    <div class="speed">
      <div class="speedwords">
        {#each [['slow', 2], ['medium', 5], ['fast', 9]] as [w, v] (w)}
          <button class:on={speedWord(app.settings.topSpeed) === w} onclick={() => setSpeed(v as number)}>{String(w)[0].toUpperCase() + String(w).slice(1)}</button>
        {/each}
      </div>
      <input class="bigslider" type="range" min="1" max="9" step="1" bind:value={app.settings.topSpeed} onchange={() => app.save()} aria-label="Top speed" />
      <div class="dim small">Speed {app.settings.topSpeed} of 9. {SPEED_HINT[speedWord(app.settings.topSpeed)]}</div>
    </div>
    <div class="fixbox">
      <div><b>Found something with the stick?</b></div>
      <div class="dim small">Keep it in the middle of the view while the sky turns.</div>
      <button class="secondary" disabled={!mount.connected} onclick={() => { mount.trackHere(); app.say('Tracking this spot.'); }}>Track this spot</button>
    </div>
    <div class="readout">
      {#if sky}<div>Pointing <b>{Math.round(sky.alt)}° up · {compass(sky.az)}</b></div>{/if}
      {#if mount.enc}<div class="dim small mono">Motors: Az {mount.enc.az.toFixed(3)}° · Alt {mount.enc.alt.toFixed(3)}°</div>{/if}
      <div class="dim small">Arrow keys drive too (hold; two for a diagonal). Space or Esc = STOP.</div>
    </div>
  </section>

  <section class="panel" class:on={app.panel === 'setup'}>
    <fieldset>
      <legend>Telescope</legend>
      <div class="kv">
        <span class="k">Optics</span>
        <span><select bind:value={app.settings.telescope} onchange={() => app.save()}>
          {#each TELESCOPES as t (t.id)}<option value={t.id}>{t.name}</option>{/each}
        </select><br /><span class="dim small">{TELESCOPES.find((t) => t.id === app.settings.telescope)?.note}</span></span>
        <span class="k">Mount</span><span>NexStar GT</span>
        <span class="k">Connection</span><span>{mount.status === 'aux' ? 'USB cable' : mount.status === 'sim' ? 'Practice (simulated)' : 'not connected'}</span>
        {#if mount.status === 'aux'}<span class="k">Motor firmware</span><span>AZM v{mount.versions.az} · ALT v{mount.versions.alt}</span>{/if}
        <span class="k">Alignment</span><span>{mount.model.stars.length ? `${mount.model.stars.map((s) => s.name).join(' + ')}` : 'not aligned'}</span>
        {#if mount.model.stars.length}
          <span class="k">North was off by</span><span>{azOffset(mount.model).toFixed(1)}°</span>
          <span class="k">Level was off by</span><span>{mount.model.zAlt.toFixed(1)}°</span>
          {#if mount.model.quality}<span class="k">Tripod tilt</span><span>{mount.model.quality.tiltDeg.toFixed(1)}°</span>{/if}
        {/if}
      </div>
    </fieldset>
    <fieldset>
      <legend>Safety</legend>
      <label class="field">Lowest height for go-to: <b>{app.settings.altLimit}°</b>
        <input type="range" min="0" max="30" bind:value={app.settings.altLimit} onchange={() => app.save()} /></label>
      <label class="field">Countdown before moving: <b>{app.settings.countdown} s</b>
        <input type="range" min="2" max="5" bind:value={app.settings.countdown} onchange={() => app.save()} /></label>
      <p class="dim small">Sun safety is always on: no go-to in daylight or near the Sun.</p>
    </fieldset>
    <fieldset>
      <legend>Map</legend>
      <label class="row"><input type="checkbox" bind:checked={app.settings.showLines} onchange={() => app.save()} /> Constellation lines</label>
      <label class="row"><input type="checkbox" bind:checked={app.settings.showNames} onchange={() => app.save()} /> Names</label>
    </fieldset>
    <fieldset>
      <legend>Moving: go-to path and tracking</legend>
      <label class="row"><input type="radio" name="tm" value="goto" bind:group={app.settings.trackMode} onchange={() => app.save()} /> Fixed-speed go-tos (safe default): the path bends at 45°; tracking by small slow go-tos every 2 s</label>
      <label class="row"><input type="radio" name="tm" value="rate" bind:group={app.settings.trackMode} onchange={() => app.save()} /> Variable rate (experimental): straight-line go-tos and smooth tracking</label>
      <button class="secondary sm" disabled={mount.status !== 'aux' || !!mount.slewing} onclick={testRate}>Test the rate command</button>
      {#if rateResult}<p class="small">{rateResult}</p>{/if}
      <p class="dim small">Eyepiece: {app.settings.eyepiece} mm, {epNumbers(app.settings.eyepiece).mag.toFixed(0)}×, {epNumbers(app.settings.eyepiece).tfov.toFixed(2)}° view.</p>
    </fieldset>
  </section>
</aside>
