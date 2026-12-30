<script lang="ts">
  import { onMount } from 'svelte';
  import { app } from '../app/store.svelte';
  import { mount } from '../mount/controller.svelte';
  import { SkyRenderer, type Rect, type View } from '../sky/renderer';
  import { SkyFrame } from '../astro/sky';
  import { epNumbers, position } from '../catalog/objects';
  import { compass, dAz } from '../astro/vec';

  let canvas: HTMLCanvasElement;
  let r: SkyRenderer;
  const view: View = { az: 180, alt: 40, fov: 60 };
  let fovText = $state('60°');
  let lookText = $state('');
  let raf = 0;
  let fly: { stop: boolean } | null = null;

  function rect(): Rect {
    const W = r.W, H = r.H;
    const el = (id: string) => document.getElementById(id);
    const lp = el('left'), rp = el('right'), tb = el('toolbar');
    const side = (e: HTMLElement | null) => !!e && e.offsetWidth > 0 && e.offsetWidth < W * 0.6;
    const lx = side(lp) ? lp!.getBoundingClientRect().right : 0;
    const rx = side(rp) ? rp!.getBoundingClientRect().left : W;
    const ty = tb ? tb.getBoundingClientRect().bottom : 0;
    const by = side(rp) || !rp || rp.offsetWidth === 0 ? H : rp.getBoundingClientRect().top;
    return { lx, rx, ty, by };
  }

  function draw() {
    if (!r) return;
    // in Telescope mode the map centre sits on the telescope
    const scope = mount.scopeSky;
    if (app.follow === 'scope' && scope && !fly) {
      view.az = scope.az;
      view.alt = scope.alt;
    }
    const frame = new SkyFrame(new Date(), app.site);
    r.draw({
      frame,
      view,
      rect: rect(),
      data: app.data,
      objects: app.objects,
      selected: app.selected,
      scope: mount.connected ? scope : null,
      tfov: epNumbers(app.settings.eyepiece).tfov,
      free: app.follow === 'free',
      showLines: app.settings.showLines,
      showNames: app.settings.showNames,
      altLimit: app.settings.altLimit,
      alignTarget: app.align?.target?.o ?? null,
      alignTargets: app.alignTargets,
      // practice only, and only while aligning: where the pretend telescope really points
      practiceTrue: mount.status === 'sim' && app.align?.step === 'star' ? mount.practiceTrueSky : null,
    });
    app.mapCentre = { az: view.az, alt: view.alt };
    fovText = view.fov < 10 ? `${view.fov.toFixed(1)}°` : `${Math.round(view.fov)}°`;
    lookText = `Looking ${compass(view.az)} · ${Math.round(view.alt)}° up`;
  }

  /** Redraw on the next animation frame (coalesced). */
  export function redraw() {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      draw();
    });
  }

  export function flyTo(get: () => { az: number; alt: number }, opts: { fov?: number; ms?: number; then?: () => void } = {}) {
    const ms = opts.ms ?? 900;
    const from = { ...view };
    const t0 = performance.now();
    const a = (fly = { stop: false });
    const step = (t: number) => {
      if (a.stop || fly !== a) return;
      const k = Math.min(1, (t - t0) / ms), e = 1 - (1 - k) ** 3;
      const to = get();
      view.az = (from.az + dAz(from.az, to.az) * e + 360) % 360;
      view.alt = from.alt + (to.alt - from.alt) * e;
      if (opts.fov) view.fov = from.fov * (opts.fov / from.fov) ** e;
      draw();
      if (k < 1) requestAnimationFrame(step);
      else {
        fly = null;
        opts.then?.();
      }
    };
    requestAnimationFrame(step);
  }
  const stopFly = () => {
    if (fly) fly.stop = true;
    fly = null;
  };

  export function zoom(k: number) {
    view.fov = Math.max(0.5, Math.min(120, view.fov * k));
    redraw();
  }

  /** Switch follow mode; going back to the telescope flies there instead of snapping. */
  export function setFollow(mode: 'free' | 'scope') {
    if (mode === app.follow) return;
    if (mode === 'free') {
      stopFly();
      app.follow = 'free';
      return;
    }
    const s = mount.scopeSky;
    if (!s) {
      app.say('Connect the telescope (or Practice) first.');
      return;
    }
    flyTo(() => mount.scopeSky ?? s, { then: () => (app.follow = 'scope') });
    app.follow = 'scope';
  }

  /** Fly to an object and switch to Free (picking from the list). */
  export function showObject(o: import('../catalog/objects').SkyObject) {
    stopFly();
    app.follow = 'free';
    flyTo(() => position(o, new SkyFrame(new Date(), app.site)), { fov: Math.min(view.fov, 40) });
  }

  // ---------------------------------------------------------------- input
  const pointers = new Map<number, { x: number; y: number }>();
  let pinch: { d: number; fov: number } | null = null;
  let moved = false;
  let downAt = { x: 0, y: 0 };

  function onDown(e: PointerEvent) {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      moved = false;
      downAt = { x: e.clientX, y: e.clientY };
    }
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), fov: view.fov };
      moved = true;
    }
  }
  function onMove(e: PointerEvent) {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    pointers.set(e.pointerId, cur);
    if (pointers.size === 2 && pinch) {
      const [a, b] = [...pointers.values()];
      view.fov = Math.max(0.5, Math.min(120, (pinch.fov * pinch.d) / Math.max(10, Math.hypot(a.x - b.x, a.y - b.y))));
      redraw();
      return;
    }
    if (!moved && Math.hypot(cur.x - downAt.x, cur.y - downAt.y) < 6) return;
    moved = true;
    stopFly();
    app.follow = 'free';
    const k = 1 / r.pxPerDeg();
    view.az = (view.az - ((cur.x - prev.x) * k) / Math.max(0.2, Math.cos((view.alt * Math.PI) / 180)) + 360) % 360;
    view.alt = Math.max(-20, Math.min(90, view.alt + (cur.y - prev.y) * k));
    redraw();
  }
  function onUp(e: PointerEvent) {
    const tap = pointers.size === 1 && !moved;
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (tap && e.type === 'pointerup') {
      const box = canvas.getBoundingClientRect();
      const o = r.pick(e.clientX - box.left, e.clientY - box.top);
      if (o) {
        app.selected = o;
        app.panel = 'info';
        redraw();
      } else {
        const c = r.unproject(e.clientX - box.left, e.clientY - box.top);
        app.say(c.alt < 0 ? "That's below the horizon." : `Empty sky here: ${Math.round(c.alt)}° up · ${compass(c.az)}.`);
      }
    }
  }
  function onWheel(e: WheelEvent) {
    e.preventDefault();
    zoom(e.deltaY > 0 ? 1.15 : 1 / 1.15);
  }

  onMount(() => {
    r = new SkyRenderer(canvas);
    const resize = () => {
      r.resize();
      draw();
    };
    resize();
    window.addEventListener('resize', resize);
    // the sky turns and the telescope moves: redraw a few times a second
    // smooth while the telescope moves (every frame), otherwise a few times a second
    let last = 0, loop = 0;
    const frame = (t: number) => {
      const moving = !!(mount.slewing || mount.joyActive);
      if (moving || t - last > 250) { last = t; draw(); }
      loop = requestAnimationFrame(frame);
    };
    loop = requestAnimationFrame(frame);
    return () => {
      window.removeEventListener('resize', resize);
      cancelAnimationFrame(loop);
    };
  });

  // redraw when anything drawn changes
  $effect(() => {
    void [app.align, app.alignTargets, app.data, app.selected, app.settings.eyepiece, app.settings.showLines, app.settings.showNames, app.follow, app.align?.target, mount.enc, mount.model];
    redraw();
  });
</script>

<canvas
  id="sky"
  bind:this={canvas}
  onpointerdown={onDown}
  onpointermove={onMove}
  onpointerup={onUp}
  onpointercancel={onUp}
  onwheel={onWheel}
></canvas>

<div id="mapctl" class="glass">
  <button onclick={() => zoom(1 / 1.4)} title="Zoom in">＋</button>
  <span class="fovread">{fovText}</span>
  <button onclick={() => zoom(1.4)} title="Zoom out">－</button>
  <button onclick={() => setFollow('scope')} title="Back to the telescope">🔭</button>
</div>
{#if app.follow === 'free' && mount.connected}
  <!-- in Free mode, a wide, labelled way back (it keeps the zoom, like the Map follows switch) -->
  <button class="backbtn" onclick={() => setFollow('scope')}>🔭 Back to the telescope</button>
{/if}
<div id="compass" class="glass">{lookText}</div>
