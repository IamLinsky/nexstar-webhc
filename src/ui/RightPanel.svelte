<script lang="ts">
  import { app } from '../app/store.svelte';
  import { mount } from '../mount/controller.svelte';
  import { checkGoto } from '../app/safety';
  import { SkyFrame } from '../astro/sky';
  import { compass, sep } from '../astro/vec';
  import { azOffset } from '../astro/pointing';
  import { SCOPE, TELESCOPES, TYPE_LABEL, epNumbers, position } from '../catalog/objects';
  import Joystick from './Joystick.svelte';
  import SetupTab from './SetupTab.svelte';
  import EyepiecePreview from './EyepiecePreview.svelte';
  import WikiBox from './WikiBox.svelte';
  import PadSection from './PadSection.svelte';
  import { seeing } from '../catalog/advisor';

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
    // already there (just arrived, or tracking it): nothing to do until the telescope is moved off it
    const scope = mount.scopeSky;
    if (scope && sep(scope, selPos) < epNumbers(app.settings.eyepiece).tfov / 2) return { ok: false, why: '', onIt: true };
    return checkGoto({ frame: new SkyFrame(new Date(), app.site), model: mount.model, enc: mount.enc, target: selPos, altLimit: app.settings.altLimit, practice: mount.status === 'sim' });
  });

  // how well it shows tonight: a note only, "Go to it" still goes
  const faint = $derived.by(() => {
    void tick;
    return sel ? seeing(sel, new SkyFrame(new Date(), app.site), app.sky).why : '';
  });

  function goto() {
    const o = sel;
    if (!o || !gotoCheck.ok) return;
    app.goTo(app.targetFor(o));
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

  <section class="panel infopanel" class:on={app.panel === 'info'}>
    {#if sel}
     <div class="info-scroll">
      <div class="obj-head">
        <div class="obj-icon">{sel.icon}</div>
        <div><h2>{sel.name}</h2><div class="dim">{TYPE_LABEL[sel.type]}{sel.cat && sel.cat !== sel.name ? ` · ${sel.cat}` : ''}{sel.con ? ` · in ${sel.con}` : ''}</div></div>
      </div>
      {#if sel.fact}<p class="fact">{sel.fact}</p>{/if}
      <EyepiecePreview o={sel} />
      <WikiBox o={sel} />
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
      {#if selPos && selPos.alt >= app.settings.altLimit}
        <div class="visibility" class:warn={!!faint}>Up now: {Math.round(selPos.alt)}° up · {compass(selPos.az)}.{faint ? ` ${faint}: it may be hard to see.` : ''}</div>
      {/if}
     </div>
      <!-- always on screen: only the part above scrolls -->
      <div class="actions pinned">
        {#if gotoCheck.why}<div class="visibility" class:bad={!gotoCheck.ok}>{gotoCheck.why}</div>{/if}
        {#if 'onIt' in gotoCheck}<div class="dim small">The telescope is pointing at it.</div>{/if}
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
    <label class="row small"><input type="checkbox" bind:checked={app.settings.autoResume} onchange={() => app.save()} /> Automatically resume tracking after a move</label>
    <div class="fixbox">
      <div><b>Found something with the stick?</b></div>
      <div class="dim small">Keep it in the middle of the view while the sky turns.</div>
      <button class="secondary" disabled={!mount.connected} onclick={() => { mount.trackHere(); app.say('Tracking this spot.'); }}>Track this spot</button>
    </div>
    <PadSection />
    <div class="readout">
      {#if sky}<div>Pointing <b>{Math.round(sky.alt)}° up · {compass(sky.az)}</b></div>{/if}
      {#if mount.enc}<div class="dim small mono">Motors: Az {mount.enc.az.toFixed(3)}° · Alt {mount.enc.alt.toFixed(3)}°</div>{/if}
      {#if mount.tracking && mount.trackStart && mount.enc}
        {@const secs = Math.max(1, (app.now.getTime() - mount.trackStart.t0) / 1000)}
        {@const daz = ((mount.enc.az - mount.trackStart.enc.az + 540) % 360) - 180}
        {@const dalt = mount.enc.alt - mount.trackStart.enc.alt}
        {@const sgn = (x: number) => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(3)}
        <div class="small trackline">
          Tracking {mount.tracking.name} for {Math.floor(secs / 60)}:{String(Math.floor(secs % 60)).padStart(2, '0')}.
          Motors moved Az {sgn(daz)}°, Alt {sgn(dalt)}°
          <span class="dim">({((daz * 3600) / secs).toFixed(1)}″/s, {((dalt * 3600) / secs).toFixed(1)}″/s)</span>
        </div>
      {/if}
      {#if mount.connected}
        <div class="small wrapline" class:warn={Math.abs(mount.azTurn) > app.settings.wrapLimit * 0.8}>
          Cable: {Math.abs(mount.azTurn) < 1 ? 'straight (at home)' : `wound ${Math.round(Math.abs(mount.azTurn))}° ${mount.azTurn > 0 ? 'clockwise' : 'anticlockwise'} from home`} (limit {app.settings.wrapLimit}°)
        </div>
      {/if}
      <div class="dim small">Arrow keys drive too (hold; two for a diagonal). Space or Esc = STOP.</div>
    </div>
  </section>

  <section class="panel" class:on={app.panel === 'setup'}>
    <SetupTab />
  </section>
</aside>
