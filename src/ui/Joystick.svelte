<script lang="ts">
  import { app } from '../app/store.svelte';
  import { mount } from '../mount/controller.svelte';

  let mode = $state<'joy' | 'arrows'>('joy');
  let pad: HTMLDivElement | undefined = $state();
  let knob = $state({ x: 0, y: 0 }); // −1..1
  let held = false;
  let beat: ReturnType<typeof setInterval> | null = null;

  /** The stick's direction and distance from the centre (speed grows with distance, up to the top speed). */
  function send() {
    mount.setDrive(knob.x, -knob.y, app.settings.topSpeed); // screen y grows downwards
  }

  function at(e: PointerEvent) {
    const b = pad!.getBoundingClientRect();
    const R = b.width / 2;
    let x = (e.clientX - b.left - R) / (R - 38), y = (e.clientY - b.top - R) / (R - 38);
    const m = Math.hypot(x, y);
    if (m > 1) { x /= m; y /= m; }
    knob = { x, y };
    send();
  }
  function down(e: PointerEvent) {
    if (!mount.connected) return app.say('Connect the telescope (or Practice) first.');
    e.preventDefault(); // no text selection or dragging
    pad!.setPointerCapture(e.pointerId);
    held = true;
    at(e);
    beat = setInterval(send, 200); // heartbeat for the motor watchdog
  }
  function move(e: PointerEvent) {
    if (held) at(e);
  }
  function up() {
    if (!held) return;
    held = false;
    knob = { x: 0, y: 0 };
    if (beat) clearInterval(beat);
    beat = null;
    mount.releaseJoystick();
  }

  // arrow buttons: hold to move at the top speed
  let arrowBeat: ReturnType<typeof setInterval> | null = null;
  function arrowDown(e: PointerEvent, ax: number, ay: number) {
    if (!mount.connected) return app.say('Connect the telescope (or Practice) first.');
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const s = () => mount.setDrive(ax, ay, app.settings.topSpeed);
    s();
    arrowBeat = setInterval(s, 200);
  }
  function arrowUp() {
    if (arrowBeat) clearInterval(arrowBeat);
    arrowBeat = null;
    mount.releaseJoystick();
  }
  function setMode(m: 'joy' | 'arrows') {
    up();
    arrowUp();
    mode = m;
  }
</script>

<p class="dim driveline">{mode === 'joy' ? 'Drag the stick. Push further to go faster. Let go to stop.' : 'Hold a button to move. Let go to stop.'}</p>
<div class="padswitch"><div class="seg" role="group" aria-label="Drive with">
  <button class:on={mode === 'joy'} onclick={() => setMode('joy')}>Joystick</button>
  <button class:on={mode === 'arrows'} onclick={() => setMode('arrows')}>Arrow buttons</button>
</div></div>
<!-- both controls fill the same square, so nothing below moves when switching -->
<div class="drivepad">
  {#if mode === 'joy'}
    <div class="joy" bind:this={pad} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onlostpointercapture={up} role="slider" aria-label="Joystick" aria-valuenow={0} tabindex="0">
      <span class="jl n">▲</span><span class="jl s">▼</span><span class="jl w">◀</span><span class="jl e">▶</span>
      <div class="knob" style="transform: translate({knob.x * 72}px, {knob.y * 72}px)"></div>
    </div>
  {:else}
    <div class="arrowpad">
      <span></span>
      <button onpointerdown={(e) => arrowDown(e, 0, 1)} onpointerup={arrowUp} onpointercancel={arrowUp} title="Up">▲</button>
      <span></span>
      <button onpointerdown={(e) => arrowDown(e, -1, 0)} onpointerup={arrowUp} onpointercancel={arrowUp} title="Left">◀</button>
      <span></span>
      <button onpointerdown={(e) => arrowDown(e, 1, 0)} onpointerup={arrowUp} onpointercancel={arrowUp} title="Right">▶</button>
      <span></span>
      <button onpointerdown={(e) => arrowDown(e, 0, -1)} onpointerup={arrowUp} onpointercancel={arrowUp} title="Down">▼</button>
      <span></span>
    </div>
  {/if}
</div>
