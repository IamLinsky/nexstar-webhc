<script lang="ts">
  import { app } from '../app/store.svelte';
  import { SkyFrame, moonPhaseName } from '../astro/sky';
  import { compass } from '../astro/vec';
  import { position, type ObjType, type SkyObject } from '../catalog/objects';
  import { seeing } from '../catalog/advisor';
  import WeatherCard from './WeatherCard.svelte';

  let { onShow }: { onShow: (o: SkyObject) => void } = $props();

  let q = $state('');
  let filter = $state<'all' | ObjType>('all');
  const FILTERS: [typeof filter, string][] = [['all', 'All'], ['planet', 'Planets'], ['star', 'Stars'], ['cluster', 'Clusters'], ['nebula', 'Nebulae'], ['galaxy', 'Galaxies']];

  // recompute every 10 s (positions change slowly)
  const tick = $derived(Math.floor(app.now.getTime() / 10000));
  const rows = $derived.by(() => {
    void tick;
    const f = new SkyFrame(new Date(), app.site);
    const sky = app.sky;
    return app.objects.map((o) => ({ o, p: position(o, f), s: seeing(o, f, sky) }));
  });
  const moon = $derived.by(() => {
    void tick;
    const f = new SkyFrame(new Date(), app.site);
    const m = f.body('Moon');
    return { up: m.alt > 0, illum: Math.round((m.illum ?? 0) * 100), name: moonPhaseName(new Date()) };
  });
  // Tonight's best: above the lowest height, more than a dot in the telescope, and showing well with
  // tonight's sky and Moon (score = wow × how well it shows); the Moon and bright planets always count.
  // No fixed number.
  const showpiece = (o: SkyObject) => ['moon', 'jupiter', 'saturn', 'venus', 'mars'].includes(o.id);
  const best = $derived(
    rows
      .filter((r) => r.p.alt >= app.settings.altLimit && r.o.fact && (r.o.type !== 'star' || r.o.sizeArcmin > 0))
      .filter((r) => showpiece(r.o) || r.s.score >= 3.5)
      .sort((a, b) => b.s.score - a.s.score || b.p.alt - a.p.alt),
  );
  const rank = (o: SkyObject, s: string) => {
    const n = o.name.toLowerCase().replace(/^the /, '');
    return n === s ? 0 : n.startsWith(s) ? 1 : o.cat?.toLowerCase() === s ? 0 : 2;
  };
  const list = $derived.by(() => {
    const s = q.trim().toLowerCase();
    return rows
      .filter((r) => filter === 'all' || r.o.type === filter || (filter === 'planet' && r.o.type === 'moon'))
      .filter((r) => !s || r.o.name.toLowerCase().includes(s) || r.o.cat?.toLowerCase().replace(' ', '').includes(s.replace(' ', '')))
      .filter((r) => s || r.p.alt > -5)
      // when searching, the best name matches first (exact, then starts-with), then by height
      .sort((a, b) => (s ? rank(a.o, s) - rank(b.o, s) : 0) || b.p.alt - a.p.alt)
      .slice(0, 150);
  });

  function pick(o: SkyObject) {
    app.selected = o;
    app.panel = 'info';
    onShow(o);
  }
</script>

<aside id="left" class="glass">
  <div class="search"><input type="search" placeholder="🔍 Find a star, planet, galaxy…" bind:value={q} /></div>
  <div class="filters">
    {#each FILTERS as [k, label] (k)}
      <button class="fchip" class:on={filter === k} onclick={() => (filter = k)}>{label}</button>
    {/each}
  </div>
  <button class="skycond" title="How dark is the sky tonight? (set in Setup)" onclick={() => (app.panel = 'setup')}>
    <b>{app.sky.name}</b> · Moon {moon.illum}% lit, {moon.up ? 'up' : 'down'} <span class="dim">({moon.name.toLowerCase()})</span>
  </button>
  <WeatherCard />
  {#if app.dataError}<div class="err">{app.dataError}</div>{:else if !app.data}<div class="loading">Loading stars and objects…</div>{/if}

  {#if !q && best.length}
    <h3>Tonight's best <small>up now</small></h3>
    <div class="tiles">
      {#each best as r (r.o.id)}
        <button class="tile" class:sel={app.selected?.id === r.o.id} onclick={() => pick(r.o)}>
          <span class="ti">{r.o.icon}</span>
          <span><span class="tn">{r.o.name}</span><br /><span class="ta">{Math.round(r.p.alt)}° up · {compass(r.p.az)}</span>{#if r.s.why}<br /><span class="tw">{r.s.why}</span>{/if}</span>
        </button>
      {/each}
    </div>
  {/if}

  <h3>{q ? 'Found' : 'Everything up now'} <small>{list.length} shown</small></h3>
  <ul class="list">
    {#each list as r (r.o.id)}
      <li class:sel={app.selected?.id === r.o.id} class:low={r.p.alt < app.settings.altLimit} class:faint={r.s.loss > 0.6} onclick={() => pick(r.o)} onkeydown={(e) => e.key === 'Enter' && pick(r.o)} role="button" tabindex="0">
        <span class="li-i">{r.o.icon}</span>
        <span>{r.o.name}{#if r.o.cat && r.o.cat !== r.o.name}<span class="dim small"> {r.o.cat}</span>{/if}{#if r.s.why && r.p.alt >= app.settings.altLimit}<br /><span class="tw">{r.s.why}</span>{/if}</span>
        <span class="li-a">{Math.round(r.p.alt)}°</span>
      </li>
    {/each}
  </ul>
</aside>
