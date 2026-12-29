import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// GitHub Pages serves the site from /nexstar-webhc/. The dev server uses /.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/nexstar-webhc/' : '/',
  plugins: [svelte()],
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  test: { include: ['src/**/*.test.ts'] },
}));
