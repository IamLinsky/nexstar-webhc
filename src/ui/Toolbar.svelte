<script lang="ts">
  import { app } from '../app/store.svelte';
  import { mount } from '../mount/controller.svelte';
  import { epChoices, epLabel, epNumbers, maxUsefulMag } from '../catalog/objects';
  import { eyepieceFor } from '../catalog/advisor';
  import { pad, PAD_NAMES } from '../app/gamepad.svelte';
  import { weather } from '../app/weather.svelte';
  import { LP_CREDIT } from '../catalog/lightpollution';
  import WeatherCard from './WeatherCard.svelte';
  import { onMount } from 'svelte';

  onMount(() => weather.start());
  // a new key or a new location: fetch again
  $effect(() => {
    void [weather.key, app.site.lat, app.site.lon];
    weather.load();
  });
  // the clouds chip: cloud cover now, with a hint of what's coming
  const wx = $derived.by(() => {
    const f = weather.f;
    if (!weather.key) return { icon: '☁️', text: 'Clouds?' };
    if (weather.err) return { icon: '☁️', text: '—' };
    if (!f) return { icon: '☁️', text: '…' };
    const c = Math.round(f.now.cloud * 100);
    return { icon: f.now.precip >= 0.5 ? '🌧️' : c < 30 ? '✨' : c < 70 ? '⛅' : '☁️', text: `${c}%` };
  });

  let { onFollow, onPointHere, onStop }: { onFollow: (m: 'free' | 'scope') => void; onPointHere: () => void; onStop: () => void } = $props();

  let menu = $state<null | 'ep' | 'track' | 'wx' | 'lp'>(null);
  let menuPos = $state({ left: 0, top: 0 });

  function open(which: 'ep' | 'track' | 'wx' | 'lp', e: MouseEvent) {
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
      {#key mount.trackSteps}<span class="dot" class:pulse={!!mount.slewing} class:blink={!!mount.tracking}></span>{/key}{trackText.verb}{#if trackText.name}<span class="dim">{trackText.name}</span>{/if} ▾
    </button>
  </div>
  {#if pad.connected}
    <button class="chip ok" title="Game controller: button map" onclick={() => { app.panel = 'drive'; setTimeout(() => document.getElementById('padsection')?.scrollIntoView({ behavior: 'smooth' }), 50); }}>
      <span class="dot"></span>🎮 {PAD_NAMES[pad.family]}{#if pad.speedHold}<span class="dim">{pad.speedHold === 3 ? ' slow' : ' fast'}</span>{/if}
    </button>
  {/if}
  <button class="chip menu-btn" onclick={(e) => open('wx', e)} title="Cloud forecast">{wx.icon} {wx.text}</button>
  <button class="chip menu-btn" onclick={(e) => open('lp', e)} title="Light pollution at your location">🏙️ <span class="loc">{app.sky.name.replace(' sky', '')}</span>{#if app.lp && app.settings.sky === 'auto'} <span class="dim small">{app.lp.sqm.toFixed(1)}</span>{/if}</button>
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

{#if menu === 'wx'}
  <div class="menu glass-solid wxmenu" style="left:{menuPos.left}px; top:{menuPos.top}px">
    <WeatherCard onSetup={() => { menu = null; app.panel = 'setup'; }} />
  </div>
{/if}

{#if menu === 'lp'}
  <div class="menu glass-solid" style="left:{menuPos.left}px; top:{menuPos.top}px">
    <h4>Light pollution</h4>
    <div class="note"><b>{app.sky.name}</b>{#if app.sky.detail}: {app.sky.detail}{/if}.</div>
    {#if app.lp && app.settings.sky === 'auto'}
      <div class="note">Light pollution is {app.lp.ratio.toFixed(1)} × the natural sky brightness here. Darker skies (higher numbers, up to about 22) show faint galaxies and nebulae better.</div>
    {:else if app.settings.sky !== 'auto'}
      <div class="note">Set by hand in Setup.</div>
    {/if}
    <div class="note">Faint objects that will be hard to see are marked in the lists.</div>
    <button onclick={() => { menu = null; app.panel = 'setup'; }}>Change in Setup</button>
    <div class="note small">{LP_CREDIT}.</div>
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
