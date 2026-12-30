<script lang="ts">
  // Setup: deliberately minimal. Edits are staged: "Save N changes" turns into an inline list of
  // changes (old → new) with Confirm / Cancel; Undo puts the edits back. No modal, no lock.
  import { app } from '../app/store.svelte';
  import { mount } from '../mount/controller.svelte';
  import { azOffset } from '../astro/pointing';
  import { TELESCOPES, epChoices, type Eyepiece } from '../catalog/objects';
  import { SKY_LEVELS, type SkyKey } from '../catalog/advisor';
  import { LP_CREDIT } from '../catalog/lightpollution';
  import { envKey } from '../catalog/weather';
  import { NGC_CREDIT } from '../catalog/openngc';
  import type { Settings } from '../app/settings';

  type Draft = Pick<Settings, 'telescope' | 'eyepieces' | 'sky' | 'showLines' | 'showNames' | 'altLimit' | 'countdown' | 'trackMode' | 'pirateKey' | 'wrapLimit'>;
  const pick = (s: Settings): Draft =>
    structuredClone({
      telescope: s.telescope, eyepieces: $state.snapshot(s.eyepieces) as Eyepiece[], sky: s.sky, showLines: s.showLines,
      showNames: s.showNames, altLimit: s.altLimit, countdown: s.countdown, trackMode: s.trackMode, pirateKey: s.pirateKey, wrapLimit: s.wrapLimit,
    });
  let draft = $state<Draft>(pick(app.settings));
  let confirming = $state(false);

  const TRACK = { goto: 'Fixed-speed go-tos', rate: 'Variable rate (experimental)' };
  const onOff = (b: boolean) => (b ? 'on' : 'off');
  const changes = $derived.by(() => {
    const s = app.settings, out: { name: string; from: string; to: string }[] = [];
    if (draft.telescope !== s.telescope)
      out.push({ name: 'Telescope', from: TELESCOPES.find((t) => t.id === s.telescope)?.name ?? '', to: TELESCOPES.find((t) => t.id === draft.telescope)?.name ?? '' });
    for (const e of s.eyepieces) if (!draft.eyepieces.some((d) => d.id === e.id)) out.push({ name: e.name, from: 'on the list', to: 'removed' });
    for (const e of draft.eyepieces) if (!s.eyepieces.some((d) => d.id === e.id)) out.push({ name: e.name, from: 'not on the list', to: 'added' });
    const skyName = (k: Draft['sky']) => (k === 'auto' ? 'Automatic' : SKY_LEVELS[k].name);
    if (draft.sky !== s.sky) out.push({ name: 'Sky darkness', from: skyName(s.sky), to: skyName(draft.sky) });
    if (draft.showLines !== s.showLines) out.push({ name: 'Constellation lines', from: onOff(s.showLines), to: onOff(draft.showLines) });
    if (draft.showNames !== s.showNames) out.push({ name: 'Names', from: onOff(s.showNames), to: onOff(draft.showNames) });
    if (draft.altLimit !== s.altLimit) out.push({ name: 'Lowest height', from: `${s.altLimit}°`, to: `${draft.altLimit}°` });
    if (draft.countdown !== s.countdown) out.push({ name: 'Countdown', from: `${s.countdown} s`, to: `${draft.countdown} s` });
    if (draft.wrapLimit !== s.wrapLimit) out.push({ name: 'Cable wrap limit', from: `${s.wrapLimit}°`, to: `${draft.wrapLimit}°` });
    if (draft.trackMode !== s.trackMode) out.push({ name: 'Moving', from: TRACK[s.trackMode], to: TRACK[draft.trackMode] });
    const masked = (k: string) => (k ? `…${k.slice(-4)}` : 'none');
    if (draft.pirateKey.trim() !== s.pirateKey) out.push({ name: 'Weather API key', from: masked(s.pirateKey), to: masked(draft.pirateKey.trim()) });
    return out;
  });
  $effect(() => {
    if (!changes.length) confirming = false;
  });

  function save() {
    if (!confirming) return (confirming = true);
    draft.pirateKey = draft.pirateKey.trim();
    Object.assign(app.settings, structuredClone($state.snapshot(draft)));
    app.save();
    draft = pick(app.settings);
    confirming = false;
    app.say('Settings saved on this device.');
  }
  function undoOrCancel() {
    if (confirming) confirming = false;
    else draft = pick(app.settings);
  }

  // ---- eyepieces: ✕ removes (↺ brings it back until saved); ＋ adds one
  const removed = $derived(app.settings.eyepieces.filter((e) => !draft.eyepieces.some((d) => d.id === e.id)));
  const range = (e: Eyepiece) => {
    const lo = Math.min(...e.stops), hi = Math.max(...e.stops);
    return lo === hi ? `${lo} mm` : `${lo}–${hi} mm zoom`;
  };
  const power = (e: Eyepiece) => {
    const t = TELESCOPES.find((x) => x.id === draft.telescope)!;
    const ms = [Math.max(...e.stops), Math.min(...e.stops)].map((f) => Math.round(t.focal / f));
    return ms[0] === ms[1] ? `${ms[0]}×` : `${ms[0]}–${ms[1]}×`;
  };
  const fieldText = (e: Eyepiece) => (e.afov[0] === e.afov[1] ? `field ${e.afov[0]}°` : `field ${e.afov[1]}–${e.afov[0]}°`);

  let adding = $state(false);
  let add = $state({ name: '', kind: 'fixed' as 'fixed' | 'zoom', f: 25, lo: 8, hi: 24, afov: 52, afovShort: 60, afovLong: 40 });
  let addErr = $state('');
  function addEyepiece() {
    addErr = '';
    let stops: number[], afov: [number, number];
    if (add.kind === 'fixed') {
      if (!(add.f >= 2 && add.f <= 60)) return (addErr = 'Focal length 2–60 mm.');
      stops = [Number(add.f)];
      afov = [Number(add.afov), Number(add.afov)];
    } else {
      const lo = Number(add.lo), hi = Number(add.hi);
      if (!(lo >= 2 && hi <= 60 && lo < hi)) return (addErr = 'Zoom range 2–60 mm, shortest first.');
      stops = [...new Set([lo, ...[1, 2, 3].map((k) => Math.round(lo + ((hi - lo) * k) / 4)), hi])];
      afov = [Number(add.afovShort), Number(add.afovLong)];
    }
    if (!(afov[0] >= 20 && afov[0] <= 110 && afov[1] >= 20 && afov[1] <= 110)) return (addErr = 'Apparent field 20–110°.');
    const name = add.name.trim() || (add.kind === 'fixed' ? `${stops[0]} mm eyepiece` : `${stops[0]}–${stops.at(-1)} mm zoom`);
    draft.eyepieces = [...draft.eyepieces, { id: `ep${Date.now()}`, name, stops, afov }];
    adding = false;
  }

  let rateResult = $state('');
  async function testRate() {
    rateResult = 'Testing… (AZM turns about 4°)';
    rateResult = await mount.testRateCommand();
  }
</script>

<div class="setup" class:confirming>
  <p class="dim small">Saved on this device. Location and connection are set from the toolbar.</p>
  <fieldset>
    <legend>Telescope</legend>
    <label class="stack">Optics
      <select bind:value={draft.telescope}>
        {#each TELESCOPES as t (t.id)}<option value={t.id}>{t.name}</option>{/each}
      </select></label>
    <div class="dim small">{TELESCOPES.find((t) => t.id === draft.telescope)?.note} · mount: NexStar GT</div>
    <div class="kv" style="margin-top:6px">
      <span class="k">Connection</span><span>{mount.status === 'aux' ? 'USB cable' : mount.status === 'sim' ? 'Practice (simulated)' : 'not connected'}</span>
      {#if mount.status === 'aux'}<span class="k">Motor firmware</span><span>AZM v{mount.versions.az} · ALT v{mount.versions.alt}</span>{/if}
      <span class="k">Alignment</span><span>{mount.model.stars.length ? mount.model.stars.map((s) => s.name).join(' + ') : 'not aligned'}</span>
      {#if mount.model.stars.length}
        <span class="k">North was off by</span><span>{azOffset(mount.model).toFixed(1)}°</span>
        <span class="k">Level was off by</span><span>{mount.model.zAlt.toFixed(1)}°</span>
        {#if mount.model.quality}<span class="k">Tripod tilt</span><span>{mount.model.quality.tiltDeg.toFixed(1)}°</span>{/if}
      {/if}
    </div>
  </fieldset>

  <fieldset>
    <legend>Eyepieces</legend>
    <div class="eplist">
      {#each draft.eyepieces as e (e.id)}
        <div class="ep-item">
          <span><b>{range(e)}</b> · {e.name}<br /><span class="dim small">{power(e)} · {fieldText(e)}</span></span>
          <button class="rm" title="Remove this eyepiece" onclick={() => (draft.eyepieces = draft.eyepieces.filter((d) => d.id !== e.id))}>✕</button>
        </div>
      {/each}
      {#each removed as e (e.id)}
        <div class="ep-item removed">
          <span><b>{range(e)}</b> · {e.name}<br /><span class="dim small">removed</span></span>
          <button class="rm" title="Keep this eyepiece" onclick={() => (draft.eyepieces = [...draft.eyepieces, e])}>↺</button>
        </div>
      {/each}
      {#if !adding}
        <button class="ep-item add" onclick={() => (adding = true)}>＋ Add eyepiece</button>
      {:else}
        <div class="addep">
          <div class="seg"><button class:on={add.kind === 'fixed'} onclick={() => (add.kind = 'fixed')}>Fixed</button><button class:on={add.kind === 'zoom'} onclick={() => (add.kind = 'zoom')}>Zoom</button></div>
          <label class="stack">Name (optional)<input bind:value={add.name} placeholder="e.g. 25 mm Plössl" /></label>
          {#if add.kind === 'fixed'}
            <div class="row gap"><label>Focal length <input type="number" bind:value={add.f} min="2" max="60" style="width:5em" /> mm</label>
              <label>Field <input type="number" bind:value={add.afov} min="20" max="110" style="width:4.5em" />°</label></div>
          {:else}
            <div class="row gap"><label><input type="number" bind:value={add.lo} style="width:4.5em" /> to <input type="number" bind:value={add.hi} style="width:4.5em" /> mm</label></div>
            <div class="row gap"><label>Field <input type="number" bind:value={add.afovShort} style="width:4.5em" />° at the short end, <input type="number" bind:value={add.afovLong} style="width:4.5em" />° at the long end</label></div>
          {/if}
          {#if addErr}<div class="err">{addErr}</div>{/if}
          <div class="row gap"><button class="secondary sm" onclick={addEyepiece}>Add</button><button class="secondary sm" onclick={() => (adding = false)}>Cancel</button></div>
        </div>
      {/if}
    </div>
    {#if !epChoices(draft.eyepieces).length}<p class="err small">With no eyepieces, the map can't show what you'll see.</p>{/if}
  </fieldset>

  <fieldset>
    <legend>Sky map</legend>
    <label class="row"><input type="checkbox" bind:checked={draft.showLines} /> Constellation lines</label>
    <label class="row"><input type="checkbox" bind:checked={draft.showNames} /> Names</label>
    <label class="stack">How dark is your sky?
      <select bind:value={draft.sky}>
        <option value="auto">Automatic, from the light-pollution atlas</option>
        {#each Object.entries(SKY_LEVELS) as [k, v] (k)}<option value={k as SkyKey}>{v.name} (Bortle {v.bortle})</option>{/each}
      </select></label>
    <p class="dim small">
      {#if app.lp}Atlas at your location: <b>{app.lp.name}</b>, {app.lp.sqm.toFixed(1)} mag/arcsec² (light pollution {app.lp.ratio.toFixed(2)} × natural).
      {:else if app.lpError}Atlas not available ({app.lpError}): Automatic assumes a suburban sky.{:else}Reading the atlas…{/if}
      Choose a setting by hand at a dark site, or if it looks wrong. It ranks Tonight's best and warns when something will be too faint.
    </p>

  </fieldset>

  <fieldset>
    <legend>Cloud forecast</legend>
    <label class="stack">Pirate Weather API key
      <input type="password" autocomplete="off" spellcheck="false" bind:value={draft.pirateKey} placeholder={envKey() ? 'using the key built into this site' : 'paste your key'} /></label>
    <p class="dim small">Free at pirateweather.net. The key stays in this browser on this computer; it isn't uploaded anywhere except with the forecast requests to Pirate Weather.</p>
  </fieldset>

  <fieldset>
    <legend>Moving the telescope</legend>
    <label class="field">Lowest height for go-to: <b>{draft.altLimit}°</b>
      <input type="range" min="0" max="30" bind:value={draft.altLimit} /></label>
    <label class="field">Countdown before moving: <b>{draft.countdown} s</b>
      <input type="range" min="2" max="5" bind:value={draft.countdown} /></label>
    <label class="field">Cable wrap limit: <b>{draft.wrapLimit}°</b> either way from home
      <input type="range" min="90" max="540" step="15" bind:value={draft.wrapLimit} /></label>
    <p class="dim small">Counted from the "north and level" home position. A go-to that would wind the cable further asks first and can unwind it on the way; tracking stops at the limit and offers the same.</p>
    <label class="row"><input type="radio" name="tm" value="goto" bind:group={draft.trackMode} /> Fixed-speed go-tos (safe default): the path bends at 45°; tracking by small slow go-tos</label>
    <label class="row"><input type="radio" name="tm" value="rate" bind:group={draft.trackMode} /> Variable rate (experimental): straight-line go-tos and smooth tracking</label>
    <button class="secondary sm" disabled={mount.status !== 'aux' || !!mount.slewing} onclick={testRate}>Test the rate command</button>
    {#if rateResult}<p class="small">{rateResult}</p>{/if}
    <p class="small"><b>In daytime, keep the lens cap on.</b> The app won't send the telescope near the Sun by itself, but it can't stop a hand or the joystick.</p>
  </fieldset>
  <fieldset>
    <legend>About the data</legend>
    <ul class="credits small dim">
      <li>Stars and constellations: d3-celestial by Olaf Frohn (BSD-3).</li>
      <li>{NGC_CREDIT}.</li>
      <li>Sun, Moon and planets: astronomy-engine by Don Cross (MIT).</li>
      <li>{LP_CREDIT}.</li>
      <li>Cloud forecast: Pirate Weather.</li>
      <li>Summaries and pictures: Wikipedia (CC BY-SA).</li>
    </ul>
  </fieldset>
</div>

<div class="savebar">
  {#if confirming}
    <div class="confirm-q">Save these?</div>
    <ul class="changes">
      {#each changes as c (c.name + c.to)}<li><b>{c.name}</b>: <s>{c.from}</s> → <b>{c.to}</b></li>{/each}
    </ul>
  {/if}
  <!-- While confirming, Cancel sits where Save was, so a double click saves nothing -->
  <div class="row gap savebtns">
    {#if confirming}
      <button class="big go" onclick={save}>Confirm</button>
      <button class="big secondary" onclick={undoOrCancel}>Cancel</button>
    {:else}
      <button class="secondary" disabled={!changes.length} onclick={undoOrCancel}>Undo</button>
      <button class="big go" disabled={!changes.length} onclick={save}>{changes.length ? `Save ${changes.length} change${changes.length > 1 ? 's' : ''}` : 'Save changes'}</button>
    {/if}
  </div>
</div>
