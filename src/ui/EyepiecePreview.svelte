<script lang="ts">
  // "What you will see": the view in the eyepiece that is in, to scale (planets enlarged, and it says
  // so), with a plain line on what to expect and the best eyepiece for the object.
  import * as A from 'astronomy-engine';
  import { app } from '../app/store.svelte';
  import { SkyFrame } from '../astro/sky';
  import { epNumbers, type SkyObject } from '../catalog/objects';
  import { eyepieceFor, seeing } from '../catalog/advisor';

  let { o }: { o: SkyObject } = $props();
  let cv: HTMLCanvasElement | undefined = $state();

  const PREVIEW = 140; // drawing units across
  const PLANET_ZOOM = 8; // planets are drawn this much bigger: to scale they'd be a few pixels
  const PLANET_COLOR: Record<string, string> = { jupiter: '#f2c38b', saturn: '#e8d49a', mars: '#ff9a70', venus: '#fff6dc', mercury: '#d8c8b0', uranus: '#8fe0dc', neptune: '#7fa8ff' };

  const f = $derived(app.settings.eyepiece);
  const nums = $derived(epNumbers(f));
  const rec = $derived(eyepieceFor(o));
  const loss = $derived(seeing(o, new SkyFrame(new Date(), app.site), app.settings.sky).loss);
  const planetTimes = $derived.by(() => {
    const sz = (o.sizeArcmin / 60) * (PREVIEW / nums.tfov);
    const r = Math.max(1.5, (sz * PLANET_ZOOM) / 2);
    return Math.round((2 * r) / Math.max(sz, 1e-6));
  });
  const expect = $derived.by(() => {
    if (loss > 0.6) return 'So faint tonight that it may not show at all.';
    const part = o.sizeArcmin / 60 > nums.tfov ? 'It is bigger than the view. You will see part of it: ' : '';
    if (o.type === 'moon') return part ? `${part}dark patches and round craters.` : 'Big and bright, with dark patches and round craters.';
    if (o.type === 'planet') return 'A small disc. Zoom in for detail.';
    if (o.type === 'cluster') return part ? `${part}${o.sizeArcmin / 60 > 3 * nums.tfov ? 'a few' : 'many'} of its stars.` : 'Many stars close together.';
    if (o.type === 'star') return o.sizeArcmin ? 'Two bright points, close together.' : 'A bright point. Stars look like points at any power.';
    return part ? `${part}a faint grey smudge.` : 'A faint grey smudge.';
  });

  // deterministic "random" background stars
  let seed = 99;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  function draw() {
    if (!cv) return;
    const dpr = window.devicePixelRatio || 1, px = PREVIEW * dpr;
    cv.width = cv.height = px;
    const c = cv.getContext('2d')!;
    c.setTransform(px / PREVIEW, 0, 0, px / PREVIEW, 0, 0);
    const R = PREVIEW / 2, tfov = nums.tfov;
    c.save(); c.beginPath(); c.arc(R, R, R, 0, 7); c.clip();
    c.fillStyle = '#02030a'; c.fillRect(0, 0, PREVIEW, PREVIEW);
    const sz = (o.sizeArcmin / 60) * (PREVIEW / tfov);
    const disc = (x: number, y: number, r: number, col: string | CanvasGradient) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
    seed = 99;
    const planet = o.type === 'planet', count = o.type === 'moon' ? 0 : planet ? 8 : 25;
    for (let i = 0; i < count; i++) { c.globalAlpha = planet ? 0.25 : 0.3 + rnd() * 0.5; disc(rnd() * PREVIEW, rnd() * PREVIEW, planet ? 0.5 : 0.5 + rnd() * 0.7, '#fff'); }
    c.globalAlpha = 1;
    if (o.type === 'moon') {
      const r = sz / 2, waxing = A.MoonPhase(new Date()) < 180;
      const lit = new SkyFrame(new Date(), app.site).body('Moon').illum ?? 1;
      c.save(); c.translate(R, R); if (!waxing) c.scale(-1, 1);
      disc(0, 0, r, '#191b22');
      c.beginPath(); c.arc(0, 0, r, -Math.PI / 2, Math.PI / 2); c.ellipse(0, 0, r * Math.abs(2 * lit - 1), r, 0, Math.PI / 2, -Math.PI / 2, lit < 0.5);
      c.fillStyle = '#efe7c6'; c.fill(); c.clip();
      c.fillStyle = 'rgba(110,108,105,0.45)';
      for (const [a, b, s] of [[0.25, -0.5, 0.3], [-0.3, 0.45, 0.18], [-0.45, 0.12, 0.22], [0.65, 0.15, 0.27], [-0.68, -0.1, 0.14], [0.6, -0.4, 0.1], [0.25, -0.3, 0.2]])
        { c.beginPath(); c.arc(a * r, b * r, s * r, 0, 7); c.fill(); }
      c.restore();
    } else if (planet) {
      const r = Math.max(1.5, (sz * PLANET_ZOOM) / 2);
      c.save(); c.translate(R, R);
      disc(0, 0, r, PLANET_COLOR[o.id] ?? '#ddd');
      if (o.id === 'saturn') { c.rotate(0.4); c.strokeStyle = '#fff3cf'; c.lineWidth = Math.max(0.8, r * 0.3); c.beginPath(); c.ellipse(0, 0, r * 2.1, r * 0.35, 0, 0, 7); c.stroke(); }
      if (o.id === 'jupiter') { c.rotate(-0.4); for (const d of [-6, -1.5, 4.3, 5]) disc(d * Math.max(sz, 0.6) + Math.sign(d) * r * 0.9, 0, 1, '#fff'); }
      c.restore();
    } else if (o.type === 'star') {
      disc(R, R, 2.6, o.id === 'betelgeuse' ? '#ffb27a' : o.id === 'capella' ? '#ffe7a8' : '#eef3ff');
      if (o.sizeArcmin) disc(R + sz * 0.9, R - sz * 0.4, 1.8, o.id === 'albireo' ? '#9fc3ff' : '#fff');
    } else {
      const left = 1 - loss; // city light and moonlight drown the outer parts first
      if (o.type === 'cluster') {
        for (let i = 0; i < 45; i++) {
          const a = rnd() * 7, d = (Math.sqrt(rnd()) * sz) / 2, side = o.id === 'dbl' ? (i % 2 ? 0.27 : -0.27) * sz : 0, k = side ? 0.4 : 1;
          c.globalAlpha = 0.45 + 0.55 * left;
          disc(R + side + Math.cos(a) * d * k, R + Math.sin(a) * d * k, 0.6 + rnd() * 1.2, '#dfe9ff');
        }
        c.globalAlpha = 1;
      } else {
        const r = Math.max(3, (sz / 2) * left), al = Math.max(0.14, 0.75 * left ** 2);
        c.translate(R, R);
        if (o.type === 'galaxy') { c.rotate(0.6); c.scale(1, 0.4); }
        const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
        g.addColorStop(0, `rgba(205,210,215,${al})`); g.addColorStop(0.35, `rgba(205,210,215,${al * 0.45})`); g.addColorStop(1, 'rgba(205,210,215,0)');
        disc(0, 0, r, g);
      }
    }
    c.restore();
    c.strokeStyle = '#444'; c.lineWidth = 2; c.beginPath(); c.arc(R, R, R - 1, 0, 7); c.stroke();
  }

  $effect(() => {
    void [o, f, nums.tfov, loss, cv];
    draw();
  });
</script>

<div class="eyepiece">
  <div class="ep-title">What you will see</div>
  {#if !f}
    <p class="dim small">Add an eyepiece in Setup to see what it will look like.</p>
  {:else}
    <div class="ep-row">
      <canvas bind:this={cv} style="width:{PREVIEW}px; height:{PREVIEW}px"></canvas>
      <div>
        <div>With the <b>{f} mm</b> eyepiece that is in the telescope now</div>
        <div class="dim small">{Math.round(nums.mag)}× · {nums.tfov.toFixed(2)}° view</div>
      </div>
    </div>
    <p class="ep-see">{expect}</p>
    {#if o.type === 'planet'}<p class="dim small">The planet is drawn {planetTimes} times bigger here, to show its shape.</p>{/if}
    {#if rec}
      <p class="small">{#if rec.f === f}This is the best one for it.{:else}Better: {rec.zoom ? 'zoom to' : 'use'} <b>{rec.f} mm</b>, then pick it in the eyepiece menu.{/if} <span class="dim">{rec.why}</span></p>
    {/if}
  {/if}
</div>
