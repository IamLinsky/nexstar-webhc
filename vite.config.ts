import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// GitHub Pages serves the site from /nexstar-webhc/. The dev server uses /.
// `npm run preview` serves that same build, so it needs the same base.
export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? '/nexstar-webhc/' : '/',
  plugins: [svelte()],
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  // `npm run preview` serves the production build at http://localhost:4173/nexstar-webhc/, as Pages will
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  test: { include: ['src/**/*.test.ts'] },
}));
