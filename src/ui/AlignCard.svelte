<script lang="ts">
  import { app, loadAlignment } from '../app/store.svelte';
  import { mount } from '../mount/controller.svelte';
  import { checkGoto } from '../app/safety';
  import { SkyFrame } from '../astro/sky';
  import { compass, sep } from '../astro/vec';
  import { azOffset, fromSamples } from '../astro/pointing';
  import { alignCandidates, epNumbers, position, type SkyObject } from '../catalog/objects';
  import { saveAlignment } from '../app/settings';

  const a = $derived(app.align!);
  const tick = $derived(Math.floor(app.now.getTime() / 5000));
  const cands = $derived.by(() => {
    void tick;
    const f = new SkyFrame(new Date(), app.site);
    return alignCandidates(app.objects, f, a.stars.map((s) => s.sky)).slice(0, 5);
  });
  let arrived = $state(false);
  let working = $state(false);

  const saved = loadAlignment();
  const canKeep = $derived(
    !!saved && !!mount.enc && mount.model.stars.length === 0 && Date.now() - saved.savedAt < 6 * 3600e3 &&
      Math.abs(saved.enc.az - mount.enc.az) < 1 && Math.abs(saved.enc.alt - mount.enc.alt) < 1 && !(saved.enc.az === 0 && saved.enc.alt === 0),
  );

  function close() {
    app.align = null;
  }

  async function setHome() {
    working = true;
    const ok = await mount.setHome();
    working = false;
    if (!ok) return app.say("The motors didn't accept the home position. Try again.", 'error');
    saveAlignment(null);
    app.align = { step: 'star', stars: [], target: null };
    arrived = false;
  }

  function keepLast() {
    if (!saved) return;
    mount.model = fromSamples(saved.stars);
    app.say('Using the alignment from last time.');
    close();
  }

  function choose(o: SkyObject) {
    app.align = { ...a, target: { o } };
    arrived = false;
  }

  function goThere() {
    const o = a.target?.o;
    if (!o) return;
    const f = new SkyFrame(new Date(), app.site);
    const chk = checkGoto({ frame: f, model: mount.model, enc: mount.enc, target: position(o, f, true), altLimit: app.settings.altLimit, practice: mount.status === 'sim' });
    if (!chk.ok) return app.say(chk.why, 'warn');
    app.withCountdown(`Going to ${o.name}`, async () => {
      if (await mount.goto(app.targetFor(o))) {
        arrived = true;
        app.panel = 'drive';
        app.say(`${o.name} should be close. Centre it with the joystick.`);
      }
    });
  }

  async function centred() {
    const o = a.target?.o;
    if (!o) return;
    working = true;
    const m = await mount.addAlignStar(o.name, app.targetFor(o), $state.snapshot(a.stars) as any);
    working = false;
    if (!m) return app.say("Couldn't read the motor position. Try again.", 'error');
    app.saveAlignmentNow();
    app.align = { step: m.stars.length >= 2 ? 'done' : 'star', stars: m.stars, target: null };
    arrived = false;
    app.say(m.stars.length >= 2 ? 'Aligned with 2 stars ✓' : `${o.name} recorded ✓. Add a second star for better aim.`);
  }

  const tf = $derived(epNumbers(app.settings.eyepiece).tfov);
  // after 2 stars: how well does the model fit? (difference between the measured and true star separation)
  const sepErr = $derived(mount.model.quality?.sepError ?? 0);
</script>

<div id="aligncard" class="aligncard glass-solid">
  <button class="close" style="position:absolute; right:10px; top:8px" onclick={close}>✕</button>
  <div class="steps">
    <div class="st" class:done={a.step !== 'home'} class:cur={a.step === 'home'}><div class="b"></div>Set up</div>
    <div class="st" class:done={a.stars.length >= 1} class:cur={a.step === 'star' && a.stars.length === 0}><div class="b"></div>Star 1</div>
    <div class="st" class:done={a.stars.length >= 2} class:cur={a.step === 'star' && a.stars.length === 1}><div class="b"></div>Star 2</div>
  </div>

  {#if !mount.connected}
    <h2>Connect first</h2>
    <p>Connect the telescope (or Practice mode) to align it.</p>
    <button class="big go" onclick={() => (app.dialog = 'connect')}>Connect…</button>
  {:else if a.step === 'home'}
    <h2>Set up the telescope</h2>
    {#if !app.settings.site}<p class="err">Set your location first (📍 in the toolbar). <button class="secondary sm" onclick={() => (app.dialog = 'location')}>Set location</button></p>{/if}
    <ol>
      <li>Stand the tripod on firm ground and make it <b>level</b>.</li>
      <li>Turn the tube so it points <b>north</b> (towards Polaris if you can see it).</li>
      <li>Make the tube <b>level</b> (flat, not tilted up or down).</li>
      <li>Lens cap off, telescope switched on.</li>
    </ol>
    <div class="actions">
      <button class="big go" disabled={working || !app.settings.site} onclick={setHome}>It points north and level ✓</button>
      {#if canKeep}<button class="secondary" onclick={keepLast}>Keep the alignment from last time</button>{/if}
    </div>
    <p class="dim small">This tells the motors "here is zero". The star steps fix any error.</p>
  {:else if a.step === 'star'}
    <h2>{a.stars.length === 0 ? 'First star' : 'Second star'}</h2>
    {#if !a.target}
      <p>Pick a bright one you can see{a.stars.length ? ', far from the first' : ''}:</p>
      {#each cands as c (c.o.id)}
        <button class="cand" onclick={() => choose(c.o)}><span>{c.o.icon} {c.o.name}</span><span class="dim">{Math.round(c.p.alt)}° up · {compass(c.p.az)}</span></button>
      {:else}
        <p class="dim">No good bright targets are up right now{app.data ? '' : ' (still loading the star list)'}.</p>
      {/each}
      {#if a.stars.length === 1}
        <div class="actions"><button class="secondary" onclick={close}>Skip: one star is enough for now</button></div>
      {/if}
    {:else}
      <p><b>{a.target.o.icon} {a.target.o.name}</b></p>
      <ol>
        <li><button class="secondary sm" disabled={!!mount.slewing} onclick={goThere}>{mount.slewing ? 'Going…' : 'Go there 🚀'}</button>
          <span class="dim small">(or drive there yourself)</span></li>
        <li>Look through the red-dot finder and use the <b>joystick</b> to put {a.target.o.name} on the dot.</li>
        <li>Look in the eyepiece ({app.settings.eyepiece} mm). Use a slow speed (2–3) to put it in the <b>middle</b>.</li>
      </ol>
      <div class="actions">
        <button class="big go" disabled={working || !!mount.slewing} onclick={centred}>It's in the middle! ✓</button>
        <button class="secondary" onclick={() => { app.align = { ...a, target: null }; arrived = false; }}>Pick a different one</button>
      </div>
      {#if arrived}<p class="dim small">Tracking is on, so it should stay put while you centre it.</p>{/if}
      {#if mount.status === 'sim'}<p class="dim small">Practice: "It's in the middle" pretends you centred it perfectly.</p>{/if}
    {/if}
  {:else}
    <h2>Aligned! 🎉</h2>
    <div class="kv">
      <span class="k">Stars</span><span>{mount.model.stars.map((s) => s.name).join(' + ')}</span>
      <span class="k">North was off by</span><span>{azOffset(mount.model).toFixed(1)}°</span>
      <span class="k">Level was off by</span><span>{mount.model.zAlt.toFixed(1)}°</span>
      {#if mount.model.quality}<span class="k">Tripod tilt</span><span>{mount.model.quality.tiltDeg.toFixed(1)}°</span>{/if}
    </div>
    {#if sepErr > tf / 2}
      <p class="err">The two stars don't quite agree ({sepErr.toFixed(2)}°). Maybe one wasn't centred, or it was the wrong star. Redo the alignment if go-tos miss.</p>
    {:else}
      <p>Go-tos should land well inside your {tf.toFixed(1)}° view. Pick something and press <b>Go to it!</b></p>
    {/if}
    <button class="big go" onclick={close}>Let's look at things</button>
  {/if}
</div>
