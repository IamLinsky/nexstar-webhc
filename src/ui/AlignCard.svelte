<script lang="ts">
  import { app, loadAlignment } from '../app/store.svelte';
  import { mount } from '../mount/controller.svelte';
  import { checkGoto } from '../app/safety';
  import { SkyFrame } from '../astro/sky';
  import { compass } from '../astro/vec';
  import { HOME_MODEL, azOffset, fromSamples } from '../astro/pointing';
  import { alignCandidates, epNumbers, position, widestEyepiece, type SkyObject } from '../catalog/objects';
  import { saveAlignment } from '../app/settings';

  const a = $derived(app.align!);
  const tick = $derived(Math.floor(app.now.getTime() / 5000));
  // every target that is up; for the second one, the too-close ones stay in the list, dimmed
  const choices = $derived.by(() => {
    void tick;
    const f = new SkyFrame(new Date(), app.site);
    const first = a.stars[0] ?? null;
    // the same Sun zone as the go-to check: wider before any target is centred
    return alignCandidates(app.objects, f, { first: first?.sky ?? null, firstName: first?.name, skipped: a.skipped ?? [], altLimit: app.settings.altLimit, sunZone: mount.model.stars.length ? 15 : 45 });
  });
  $effect(() => {
    app.alignTargets = a.step === 'star' ? choices.filter((c) => c.ok).map((c) => c.o) : [];
    return () => (app.alignTargets = []);
  });
  let working = $state(false);
  const widestText = $derived.by(() => {
    const w = widestEyepiece();
    return !w ? 'none is on the list yet (Setup)' : w.zoom ? `the zoom, set to ${w.f} mm` : `the ${w.f} mm`;
  });

  const saved = loadAlignment();
  const canKeep = $derived(
    !!saved && !!mount.enc && mount.model.stars.length === 0 && Date.now() - saved.savedAt < 6 * 3600e3 &&
      Math.abs(saved.enc.az - mount.enc.az) < 1 && Math.abs(saved.enc.alt - mount.enc.alt) < 1 && !(saved.enc.az === 0 && saved.enc.alt === 0),
  );

  // the first usable target is chosen until the user picks another
  $effect(() => {
    if (a.step !== 'star' || mount.slewing) return;
    const ok = choices.filter((c) => c.ok).map((c) => c.o);
    if (!a.target || !ok.some((o) => o.id === a.target!.o.id)) {
      if (ok[0]?.id !== a.target?.o.id) app.align = { ...a, target: ok[0] ? { o: ok[0] } : null };
    }
  });

  const close = () => (app.align = null);
  // where we are in the 4 steps: Where?, Set up, First target, Second target
  const stepNo = $derived(a.step === 'where' ? 1 : a.step === 'home' ? 2 : a.step === 'star' ? 3 + Math.min(1, a.stars.length) : 4);
  function back() {
    if (a.step === 'home') app.align = { ...a, step: 'where' };
    else if (a.step === 'star' && a.stars.length === 0) app.align = { ...a, step: 'home', target: null };
    else if (a.step === 'star') {
      // back from the second target: redo the first one
      mount.model = HOME_MODEL;
      app.align = { step: 'star', stars: [], target: null, skipped: [] };
    }
  }
  const site = $derived(app.settings.site);

  async function setHome() {
    working = true;
    const ok = await mount.setHome();
    working = false;
    if (!ok) return app.say("The motors didn't accept the home position. Try again.", 'error');
    saveAlignment(null);
    app.align = { step: 'star', stars: [], target: null, skipped: [] };
  }

  function keepLast() {
    if (!saved) return;
    mount.model = fromSamples(saved.stars);
    app.say('Using the alignment from last time.');
    close();
  }

  function choose(o: SkyObject) {
    arrived = null;
    app.align = { ...a, target: { o } };
    app.showOnMap(o);
  }

  function hidden() {
    const o = a.target?.o;
    if (!o) return;
    app.align = { ...a, target: null, skipped: [...(a.skipped ?? []), o.id] };
  }

  // "Go there" is done once it has arrived, until another target is picked or the telescope is driven
  let arrived = $state<{ id: string; drive: number } | null>(null);
  const wentThere = (id: string) => !!arrived && arrived.id === id && arrived.drive === mount.driveCount;

  function goThere() {
    const o = a.target?.o;
    if (!o) return;
    const f = new SkyFrame(new Date(), app.site);
    const chk = checkGoto({ frame: f, model: mount.model, enc: mount.enc, target: position(o, f, true), altLimit: app.settings.altLimit, practice: mount.status === 'sim' });
    if (!chk.ok) return app.say(chk.why, 'warn');
    app.withCountdown(`Going to ${o.name}`, async () => {
      if (await mount.goto(app.targetFor(o))) {
        arrived = { id: o.id, drive: mount.driveCount };
        app.panel = 'drive';
        app.say(`Arrived near ${o.name}. Centre it with the finder and the joystick.`);
      }
    }, app.targetFor(o));
  }

  async function centred() {
    const o = a.target?.o;
    if (!o) return;
    working = true;
    const m = await mount.addAlignStar(o.name, app.targetFor(o), $state.snapshot(a.stars) as any);
    working = false;
    if (!m) return app.say("Couldn't read the motor position. Try again.", 'error');
    app.saveAlignmentNow();
    app.align = { step: m.stars.length >= 2 ? 'done' : 'star', stars: m.stars, target: null, skipped: [] };
    app.say(`${o.name} recorded.`);
  }

  const tf = $derived(epNumbers(app.settings.eyepiece).tfov);
  const sepErr = $derived(mount.model.quality?.sepError ?? 0);
  const howToSpot = (o: SkyObject) => (o.type === 'moon' ? '' : o.type === 'planet' ? 'It looks like a bright star that doesn’t twinkle.' : 'It is one of the brightest stars.');
</script>

<div id="aligncard" class="aligncard glass-solid">
  <div class="ac-head">
    <button class="icon" title="Back" aria-label="Back" disabled={a.step === 'where' || a.step === 'done' || !!mount.slewing} onclick={back}>←</button>
    <small class="dim">{a.step === 'done' ? 'Done' : `Step ${stepNo} of 4`}</small>
    <button class="icon" title="Close" aria-label="Close" onclick={close}>✕</button>
  </div>
  <div class="steps">
    <div class="st" class:done={a.step !== 'where'} class:cur={a.step === 'where'}><div class="b"></div>Where?</div>
    <div class="st" class:done={a.step === 'star' || a.step === 'done'} class:cur={a.step === 'home'}><div class="b"></div>Set up</div>
    <div class="st" class:done={a.stars.length >= 1} class:cur={a.step === 'star' && a.stars.length === 0}><div class="b"></div>First target</div>
    <div class="st" class:done={a.stars.length >= 2} class:cur={a.step === 'star' && a.stars.length === 1}><div class="b"></div>Second target</div>
  </div>

  {#if !mount.connected}
    <h2>Connect first</h2>
    <p>Connect the telescope (or Practice mode) to align it.</p>
    <button class="big go" onclick={() => (app.dialog = 'connect')}>Connect…</button>
  {:else if a.step === 'where'}
    <h2>Where are you?</h2>
    <p class="dim">Location and time decide where everything is in the sky.</p>
    {#if site}
      <p>Same place as last time: <b>{site.label ?? 'saved place'}</b> <span class="dim small">({site.lat.toFixed(2)}°, {site.lon.toFixed(2)}°)</span></p>
      <p class="dim small">Time from this laptop: {app.now.toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</p>
      <div class="actions">
        <button class="big go" onclick={() => (app.align = { ...a, step: 'home' })}>Use this place</button>
        <button class="secondary" onclick={() => (app.dialog = 'location')}>Somewhere else…</button>
      </div>
    {:else}
      <p>No location saved yet.</p>
      <button class="big go" onclick={() => (app.dialog = 'location')}>Set the location…</button>
    {/if}
  {:else if a.step === 'home'}
    <h2>Get the telescope ready</h2>
    {#if !app.settings.site}<p class="err">Set your location first. <button class="secondary sm" onclick={() => (app.dialog = 'location')}>Set location</button></p>{/if}
    <ol class="big-steps">
      <li><span>📐</span><div><b>Level the tripod.</b> Use the bubble level if it has one.</div></li>
      <li><span>🧭</span><div><b>Point the tube north</b> and make it <b>level</b>. This is where the app starts counting from. It doesn't need to be exact.</div></li>
      <li><span>👁️</span><div><b>Put in the widest eyepiece:</b> {widestText}. It shows the most sky, so the targets are easier to find.</div></li>
      <li><span>🔴</span><div><b>Lens caps off</b> and the <b>red-dot finder</b> switched on.</div></li>
    </ol>
    <p class="dim small">Polaris, the North Star, marks north.</p>
    <div class="actions">
      <button class="big go" disabled={working || !app.settings.site} onclick={setHome}>Ready</button>
      {#if canKeep}<button class="secondary" onclick={keepLast}>Keep the alignment from last time</button>{/if}
    </div>
  {:else if a.step === 'star'}
    {@const t = a.target?.o}
    <h2>{a.stars.length === 0 ? 'First target' : 'Second target'}{t ? `: ${t.name}` : ''}</h2>
    {#if a.stars.length === 1}<p class="dim small">Recommended: it corrects tripod tilt. You can skip it.</p>{/if}
    {#if t}<p><b>{t.name}</b> is in the {compass(position(t, new SkyFrame(new Date(), app.site)).az)}. {howToSpot(t)}</p>{/if}
    <div class="tiles">
      {#each choices as c (c.o.id)}
        <button class="tile" class:sel={t?.id === c.o.id} class:off={!c.ok} disabled={!c.ok || !!mount.slewing} onclick={() => choose(c.o)}>
          <span class="ti">{c.o.icon}</span>
          <span><span class="tn">{c.o.name}</span><br /><span class="ta">{Math.round(c.p.alt)}° up · {compass(c.p.az)} · mag {c.o.mag.toFixed(1)}</span>
            {#if c.why}<br /><span class="tw">{c.why}</span>{/if}</span>
        </button>
      {:else}
        <p class="dim">No bright targets are high enough right now{app.data ? '' : ' (still loading the star list)'}.</p>
      {/each}
    </div>
    {#if t}
      {#if mount.slewing}
        <p><b>Moving to {t.name}…</b> STOP stops it at once.</p>
      {:else}
        <p class="dim small">{a.stars.length === 0 ? 'The first go-to is rough and may stop to one side. Use the red-dot finder, then the eyepiece, and the joystick at a slow speed to centre it.' : 'It should land close now. Centre it at a slow speed.'}</p>
      {/if}
      <div class="actions">
        <button class="big go" disabled={!!mount.slewing || wentThere(t.id)} onclick={goThere}>Go there</button>
        <button class="big go" disabled={working || !!mount.slewing} onclick={centred}>It's centred</button>
        <div class="row gap">
          <button class="secondary" onclick={() => (app.panel = 'drive')}>Show joystick</button>
          <button class="secondary" disabled={!!mount.slewing} onclick={hidden}>Can't see it (hidden)</button>
          {#if a.stars.length === 1}<button class="secondary" onclick={close}>Skip</button>{/if}
        </div>
      </div>
      {#if mount.status === 'sim'}<p class="dim small">Practice: the dashed red circle shows where the pretend telescope really points (as the eyepiece would). Centre the target in it with the joystick, then press "It's centred".</p>{/if}
    {/if}
  {:else}
    {@const w = widestEyepiece()}
    <h2>Aligned</h2>
    <div class="kv">
      <span class="k">Targets</span><span>{mount.model.stars.map((s) => s.name).join(' + ')}</span>
      <span class="k">North was off by</span><span>{azOffset(mount.model).toFixed(1)}°</span>
      <span class="k">Level was off by</span><span>{mount.model.zAlt.toFixed(1)}°</span>
      {#if mount.model.quality}<span class="k">Tripod tilt</span><span>{mount.model.quality.tiltDeg.toFixed(1)}°</span>{/if}
    </div>
    {#if sepErr > tf / 2}
      <p class="err">The two targets don't quite agree ({sepErr.toFixed(2)}°). One may not have been centred, or it was the wrong star. Redo the alignment if go-tos miss.</p>
    {:else}
      <p>{#if w}Things should land inside the {epNumbers(w.f).tfov.toFixed(2)}° view at {w.f} mm{w.zoom ? ', so look there first, then zoom in' : ''}.{/if} If something isn't quite centred after a go-to, centre it and press <b>Track this spot</b> on the Drive tab.</p>
    {/if}
    <button class="big go" onclick={close}>Done</button>
  {/if}
</div>
