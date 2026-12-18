import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // works under a GitHub Pages sub-path
  build: { target: 'es2022', chunkSizeWarningLimit: 4000, rollupOptions: { input: { main: 'index.html', debug: 'debug.html' } } },
  server: { port: 5199, strictPort: true },
});
