<script lang="ts">
  // Game controller section of the Drive tab: status, controller type, button map with a live test.
  import { pad, PAD_LABELS, PAD_NAMES, type PadFamily } from '../app/gamepad.svelte';

  const k = $derived(PAD_LABELS[pad.family]);
  // [control, action, button indexes that light it up]
  const rows = $derived([
    ['Right stick', 'Drive the telescope (further = faster)', []],
    ['Left stick ↕', 'Zoom the map (Telescope mode)', []],
    ['D-pad ↑ / ↓', 'Shorter / longer eyepiece', [12, 13]],
    [k.track, 'Track: point telescope here', [0]],
    [k.stop, 'STOP', [1]],
    [`Hold ${k.slow}`, 'Slow (speed 3)', [4]],
    [`Hold ${k.fast}`, 'Fast (speed 9)', [5]],
  ] as [string, string, number[]][]);
  const stick = (i: number) => Math.hypot(pad.axes[i] ?? 0, pad.axes[i + 1] ?? 0) > 0.15;
</script>

<fieldset class="padbox" id="padsection">
  <legend>🎮 Game controller</legend>
  {#if pad.connected}
    <div><span class="dot"></span> <b>{PAD_NAMES[pad.family]} controller</b> connected{#if pad.speedHold}<span class="dim"> · speed {pad.speedHold} while held</span>{/if}</div>
    <div class="seg padseg" role="group" aria-label="Controller type">
      {#each Object.entries(PAD_NAMES) as [f, n] (f)}
        <button class:on={pad.family === f} onclick={() => (pad.family = f as PadFamily)}>{n}</button>
      {/each}
    </div>
    <div class="kv padmap">
      {#each rows as [c, a, btns], i (c)}
        {@const lit = btns.some((x) => pad.pressed[x]) || (i === 0 && stick(2)) || (i === 1 && Math.abs(pad.axes[1] ?? 0) > 0.15)}
        <span class="k" class:lit>{c}</span><span class:lit>{a}</span>
      {/each}
    </div>
    <div class="dim small">Buttons are matched by position, so the bottom button always tracks, whatever its letter. Press a button to see it light up.</div>
  {:else}
    <div class="dim small">Got a game controller? Plug it in (USB or Bluetooth) and press any button on it.</div>
  {/if}
</fieldset>
