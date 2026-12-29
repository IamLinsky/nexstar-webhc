<script lang="ts">
  // After a STOP: one button to carry on. It only offers; nothing moves until it is pressed.
  import { app } from '../app/store.svelte';
  import { mount } from '../mount/controller.svelte';
  import { checkGoto } from '../app/safety';
  import { SkyFrame } from '../astro/sky';
  import { sep } from '../astro/vec';
  import { epNumbers } from '../catalog/objects';

  const r = $derived(app.resume!);

  function go() {
    const { t, goto } = r;
    const f = new SkyFrame(new Date(), app.site);
    const sky = t.at(f), scope = mount.scopeSky;
    // following again needs no countdown while the telescope still points there
    if (!goto && scope && sep(scope, sky) < epNumbers(app.settings.eyepiece).tfov / 2) {
      mount.startTracking(t);
      app.resume = null;
      return app.say(`Following ${t.name} again.`);
    }
    const chk = checkGoto({ frame: f, model: mount.model, enc: mount.enc, target: sky, altLimit: app.settings.altLimit, practice: mount.status === 'sim' });
    if (!chk.ok) return app.say(chk.why, 'warn');
    app.withCountdown(`Going to ${t.name}`, async () => {
      if (await mount.goto(t)) app.say(`Arrived at ${t.name}.`);
    }, t);
  }
</script>

<div class="resume glass-solid">
  <button class="big go" onclick={go}>{r.goto ? `Go to ${r.t.name}` : `Follow ${r.t.name} again`}</button>
  <button class="icon" title="Close" aria-label="Close" onclick={() => (app.resume = null)}>✕</button>
</div>
