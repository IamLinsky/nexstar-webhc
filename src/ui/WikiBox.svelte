<script lang="ts">
  // Two sentences and a picture from Wikipedia for the selected object, with a link to read more.
  import { wikiSummary, type WikiSummary } from '../catalog/wiki';
  import type { SkyObject } from '../catalog/objects';

  let { o }: { o: SkyObject } = $props();
  let w = $state.raw<WikiSummary | null>(null);
  let loading = $state(false);
  $effect(() => {
    const me = o;
    w = null;
    loading = true;
    wikiSummary(me)
      .then((r) => { if (me === o) w = r; })
      .catch(() => {})
      .finally(() => { if (me === o) loading = false; });
  });
</script>

{#if w}
  <div class="wiki">
    {#if w.thumb}<img src={w.thumb} alt="" loading="lazy" referrerpolicy="no-referrer" />{/if}
    <p>{w.extract}</p>
    <a href={w.url} target="_blank" rel="noopener">Read more on Wikipedia ↗</a>
  </div>
{:else if loading}
  <p class="dim small">Looking it up on Wikipedia…</p>
{/if}
