<script lang="ts">
  import { onMount } from 'svelte';
  import { mount } from '../mount/controller.svelte';

  // How far along the go-to is, from its estimated time (refreshed a few times a second)
  let now = $state(Date.now());
  onMount(() => {
    const t = setInterval(() => (now = Date.now()), 200);
    return () => clearInterval(t);
  });
  const info = $derived(mount.slewInfo);
  const done = $derived(info ? Math.min(0.98, (now - info.t0) / 1000 / info.secs) : 0);
  const left = $derived(info ? Math.max(1, Math.ceil(info.secs - (now - info.t0) / 1000)) : 0);
</script>

{#if info}
  <div class="movecard glass-solid">
    <div class="mv-text"><span>Moving to {info.name}</span><b>{left} s</b></div>
    <div class="mv-track" style="background-size: {done * 100}% 100%"><span class="mv-rocket" style="left: {done * 100}%">🚀</span></div>
  </div>
{/if}
