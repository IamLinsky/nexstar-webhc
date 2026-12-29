<script lang="ts">
  import { app } from '../app/store.svelte';
  import { mount } from '../mount/controller.svelte';
  import { epChoices, epLabel, epNumbers, maxUsefulMag } from '../catalog/objects';
  import { eyepieceFor } from '../catalog/advisor';
  import { pad, PAD_NAMES } from '../app/gamepad.svelte';

  let { onFollow, onPointHere, onStop }: { onFollow: (m: 'free' | 'scope') => void; onPointHere: () => void; onStop: () => void } = $props();

  let menu = $state<null | 'ep' | 'track'>(null);
  let menuPos = $state({ left: 0, top: 0 });

  function open(which: 'ep' | 'track', e: MouseEvent) {
    if (menu === which) return (menu = null);
    const b = (e.currentTarget as HTMLElement).getBoundingClientRect();
    menuPos = { left: Math.min(b.left, window.innerWidth - 300), top: b.bottom + 6 };
    menu = which;
  }

  const conn = $derived.by(() => {
    if (mount.status === 'connecting') return { cls: 'warn', text: 'Connecting…' };
    if (mount.status === 'sim') return { cls: 'ok', text: 'Practice' };
    if (mount.status === 'aux') return mount.answering ? { cls: 'ok', text: 'Telescope' } : { cls: 'bad', text: 'Not answering' };
    return { cls: 'off', text: 'Connect' };
  });
  const alignText = $derived(mount.model.stars.length ? `Aligned: ${mount.model.stars.length} target${mount.model.stars.length > 1 ? 's' : ''}` : 'Align');
  const timeText = $derived(app.now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
  const trackText = $derived.by(() => {
    if (mount.slewing) return { verb: 'Going to', name: mount.slewing, cls: 'track' };
    if (mount.tracking) return { verb: 'Tracking', name: mount.tracking.name, cls: 'track' };
    if (mount.joyActive) return { verb: 'Driving', name: '', cls: 'track' };
    return { verb: 'Stopped', name: '', cls: 'track off' };
  });
  const best = $derived(app.selected ? eyepieceFor(app.selected)?.f ?? null : null);
</script>

<svelte:window onclick={(e) => { if (!(e.target as HTMLElement).closest('.menu, .menu-btn')) menu = null; }} />

<header id="toolbar" class="glass">
  <div class="brand">🔭 <b>[App name]</b></div>
  <div class="tb-scroll">
    <button class="chip {conn.cls}" onclick={() => (app.dialog = 'connect')} title="Telescope connection">
      <span class="dot" class:pulse={mount.status === 'connecting'}></span>{conn.text}
    </button>
    <button class="chip" class:warn={!mount.model.stars.length} onclick={() => (app.align = { step: 'where', stars: [], target: null, skipped: [] })} title="Alignment">
      🎯 {alignText}
    </button>
    <div class="seg" role="group" aria-label="Sky map follows">
      <span class="seg-label">Map follows</span>
      <button class:on={app.follow === 'free'} onclick={() => onFollow('free')}>✋ Free</button>
      <button class:on={app.follow === 'scope'} onclick={() => onFollow('scope')}>🔭 Telescope</button>
    </div>
    <button class="chip menu-btn" onclick={(e) => open('ep', e)} title="Which eyepiece is in the telescope?">
      👁 {app.settings.eyepiece} mm ▾{#if best && best !== app.settings.eyepiece}<span class="tipdot"></span>{/if}
    </button>
    <button class="chip menu-btn {trackText.cls}" onclick={(e) => open('track', e)} title="Telescope status">
      <span class="dot" class:pulse={!!mount.slewing}></span>{trackText.verb}{#if trackText.name}<span class="dim">{trackText.name}</span>{/if} ▾
    </button>
  </div>
  {#if pad.connected}
    <button class="chip ok" title="Game controller: button map" onclick={() => { app.panel = 'drive'; setTimeout(() => document.getElementById('padsection')?.scrollIntoView({ behavior: 'smooth' }), 50); }}>
      <span class="dot"></span>🎮 {PAD_NAMES[pad.family]}{#if pad.speedHold}<span class="dim">{pad.speedHold === 3 ? ' slow' : ' fast'}</span>{/if}
    </button>
  {/if}
  <button class="chip" onclick={() => (app.dialog = 'location')} title="Location and time">
    📍 <span class="loc">{app.settings.site ? (app.settings.site.label ?? 'Here') : 'Set location'}</span> {timeText}
  </button>
  <button class="icon" class:on={app.night} onclick={() => (app.night = !app.night)} title="Night vision (red) mode">🌙</button>
  <button class="estop" onclick={onStop} title="Stop the telescope now (Space or Esc)">STOP</button>
</header>

{#if menu === 'ep'}
  <div class="menu glass-solid" style="left:{menuPos.left}px; top:{menuPos.top}px">
    <h4>Eyepiece in the {app.settings.telescope === 'nexstar102gt' ? 'telescope' : 'Draco 62'}</h4>
    {#each epChoices().map((c) => c.f) as f (f)}
      {@const n = epNumbers(f)}
      <button class:on={app.settings.eyepiece === f} onclick={() => { app.settings.eyepiece = f; app.save(); menu = null; }}>
        <span>{epLabel(f)}<br /><span class="dim small">{n.mag.toFixed(0)}× · {n.tfov.toFixed(2)}° view</span></span>
        {#if best === f}<span class="best">⭐ best for {app.selected?.name}</span>{/if}
        {#if n.mag > maxUsefulMag()}<span class="warnt">too much zoom for this telescope</span>{/if}
      </button>
    {/each}
  </div>
{/if}

{#if menu === 'track'}
  <div class="menu glass-solid" style="left:{menuPos.left}px; top:{menuPos.top}px">
    <button disabled={!mount.connected} onclick={() => { menu = null; onPointHere(); }}>
      <span>🎯 Point telescope here<br /><span class="dim small">{app.follow === 'free' ? 'map centre' : mount.trackPaused ? `resume ${mount.trackPaused.name}` : 'track where it points'}</span></span>
    </button>
    <button disabled={!mount.tracking} onclick={async () => { menu = null; const t = mount.tracking; await mount.stop(); if (t) app.resume = { t, goto: false }; }}>⏸ Pause tracking</button>
  </div>
{/if}
