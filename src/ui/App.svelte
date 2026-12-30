<script lang="ts">
  import { onMount } from 'svelte';
  import { app, boot } from '../app/store.svelte';
  import { mount } from '../mount/controller.svelte';
  import { checkGoto } from '../app/safety';
  import { SkyFrame } from '../astro/sky';
  import SkyMap from './SkyMap.svelte';
  import Toolbar from './Toolbar.svelte';
  import LeftPanel from './LeftPanel.svelte';
  import RightPanel from './RightPanel.svelte';
  import ConnectDialog from './ConnectDialog.svelte';
  import LocationDialog from './LocationDialog.svelte';
  import AlignCard from './AlignCard.svelte';
  import MoveCard from './MoveCard.svelte';
  import ResumeCard from './ResumeCard.svelte';
  import WrapPrompt from './WrapPrompt.svelte';
  import { pad } from '../app/gamepad.svelte';
  import { epChoices, epLabel } from '../catalog/objects';

  let map: SkyMap;

  function estop() {
    // remember what it was doing, so the card after STOP can offer to carry on
    const going = app.countdown?.target ?? mount.slewTarget;
    const following = mount.tracking;
    app.cancelCountdown();
    mount.stop();
    if (!app.align) app.resume = going ? { t: going, goto: true } : following ? { t: following, goto: false } : app.resume;
    app.say('Stopped.');
  }

  /** "Point telescope here": Free mode = map centre (with checks and countdown); else resume/track here. */
  function pointHere() {
    if (!mount.connected) return;
    if (app.follow === 'free') {
      const c = { ...app.mapCentre };
      const f = new SkyFrame(new Date(), app.site);
      const chk = checkGoto({ frame: f, model: mount.model, enc: mount.enc, target: c, altLimit: app.settings.altLimit, practice: mount.status === 'sim' });
      if (!mount.model.stars.length) return app.say('Align the telescope first (🎯 Align).', 'warn');
      if (!chk.ok) return app.say(chk.why, 'warn');
      const rd = f.toRaDec(SkyFrame.unrefract(c));
      const t = { name: 'the map centre', at: (fr: SkyFrame) => fr.altaz(rd.ra, rd.dec, true) };
      app.goTo(t);
    } else if (mount.trackPaused) {
      mount.startTracking(mount.trackPaused);
    } else {
      mount.trackHere();
    }
  }

  // keyboard: Space / Esc = STOP (always, even in inputs); arrows = drive
  const KEYS: Record<string, [number, number]> = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
  const held = new Set<string>();
  let keyBeat: ReturnType<typeof setInterval> | null = null;
  function sendKeys() {
    let x = 0, y = 0;
    for (const k of held) { x += KEYS[k][0]; y += KEYS[k][1]; }
    const l = Math.hypot(x, y) || 1; // two arrows: a diagonal at full speed
    mount.setDrive(x / l, y / l, app.settings.topSpeed);
  }
  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape' || (e.key === ' ' && !(e.target as HTMLElement).matches('input[type=text], input[type=search], input:not([type])'))) {
      e.preventDefault();
      estop();
      return;
    }
    // arrows always drive the telescope, also when a slider, tick box or button has the focus
    // (preventDefault stops the slider from moving); only text boxes and menus keep them
    if ((e.target as HTMLElement).matches('input[type=text], input[type=search], input[type=number], input[type=password], input:not([type]), select, textarea')) return;
    if (!KEYS[e.key]) return;
    e.preventDefault(); // every press, repeats included, so a focused slider never moves
    if (!e.repeat && mount.connected) {
      held.add(e.key);
      sendKeys();
      keyBeat ??= setInterval(sendKeys, 200);
    }
  }
  function onKeyUp(e: KeyboardEvent) {
    if (!held.delete(e.key)) return;
    if (held.size) return sendKeys();
    if (keyBeat) clearInterval(keyBeat);
    keyBeat = null;
    mount.releaseJoystick();
  }
  // losing focus or hiding the page stops manual driving (the watchdog would too)
  function onBlur() {
    if (held.size || mount.joyActive) {
      held.clear();
      if (keyBeat) clearInterval(keyBeat);
      keyBeat = null;
      mount.releaseJoystick();
    }
  }

  onMount(() => {
    app.showOnMap = (o) => map.showObject(o);
    // game controller: the same actions as the screen and keyboard
    pad.start({
      track: () => pointHere(),
      stop: () => estop(),
      zoom: (k) => { if (app.follow === 'scope') map.zoom(k); },
      eyepiece: (dir) => {
        const fs = epChoices().map((c) => c.f);
        const i = fs.indexOf(app.settings.eyepiece);
        const next = fs[Math.max(0, Math.min(fs.length - 1, (i < 0 ? fs.length - 1 : i) - dir))];
        if (next && next !== app.settings.eyepiece) { app.settings.eyepiece = next; app.save(); app.say(`Eyepiece: ${epLabel(next)}`); }
      },
      topSpeed: () => app.settings.topSpeed,
    });
    boot();
    if (!app.settings.site) app.dialog = 'location';
    const vis = () => document.hidden && onBlur();
    document.addEventListener('visibilitychange', vis);
    return () => document.removeEventListener('visibilitychange', vis);
  });

  $effect(() => {
    document.body.classList.toggle('night', app.night);
  });
  // a go-to puts the map on the telescope, so you can watch it move
  $effect(() => {
    if (mount.slewing && app.follow !== 'scope') map?.setFollow('scope');
  });
  // the card after STOP goes once the telescope has something new to do, or the connection is gone
  $effect(() => {
    if (app.resume && (mount.slewing || mount.tracking || mount.joyActive || !mount.connected)) app.resume = null;
  });
  // keep the align card in sync after a lost connection
  $effect(() => {
    if (!mount.connected && app.align?.target) app.align = { ...app.align, target: null };
  });
</script>

<svelte:window onkeydown={onKeyDown} onkeyup={onKeyUp} onblur={onBlur} />

<SkyMap bind:this={map} />
<Toolbar onFollow={(m) => map.setFollow(m)} onPointHere={pointHere} onStop={estop} />
<LeftPanel onShow={(o) => map.showObject(o)} />
<RightPanel />

{#if mount.status === 'aux' && !mount.answering}
  <div class="banner error">The telescope isn't answering. Check the cable and power. If it's moving, switch it off.</div>
{:else if mount.status === 'none' && !app.dialog}
  <div class="banner warn">Not connected. <button class="secondary sm" onclick={() => (app.dialog = 'connect')}>Connect…</button></div>
{/if}

{#if app.align}<AlignCard />{/if}
{#if app.dialog === 'connect'}<ConnectDialog />{/if}
{#if app.dialog === 'location'}<LocationDialog />{/if}

{#if app.wrapAsk}<WrapPrompt />{/if}

{#if app.countdown}
  <div class="overlay">
    <div class="cd-box">
      <div>{app.countdown.label}</div>
      <div class="cd-num">{app.countdown.n}</div>
      <div class="dim">The telescope is about to move.</div>
      <div class="row center gap">
        <button class="secondary" onclick={() => { app.cancelCountdown(); app.say('Cancelled.'); }}>Cancel</button>
        <button class="estop" onclick={estop}>STOP</button>
      </div>
    </div>
  </div>
{/if}

{#if mount.slewInfo}<MoveCard />{:else if app.resume}<ResumeCard />{/if}

{#if app.toast}
  <div class="toast {app.toast.kind}">{app.toast.text}</div>
{/if}
