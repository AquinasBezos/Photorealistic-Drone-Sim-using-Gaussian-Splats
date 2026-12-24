import { mkdirSync, writeFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/** Lets the track editor save into tracks/. Only exists in the dev server, never on the website. */
const saveTracks: Plugin = {
  name: 'save-tracks', apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/__track', (q, r) => {
      if (q.method !== 'POST' || !q.headers['content-type']?.startsWith('application/json')) { r.writeHead(405).end(); return; } let body = '';
      q.on('data', d => { body += d; if (body.length > 200_000) q.destroy(); }); q.on('end', () => {
        try { const t = JSON.parse(body) as { name?: unknown }, name = String(t.name ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'track'; mkdirSync('tracks', { recursive: true }); writeFileSync(`tracks/${name}.json`, `${JSON.stringify(t, null, 1)}\n`); r.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ file: `tracks/${name}.json` })); } catch (e) { r.writeHead(400).end(String(e)); }
      });
    });
  },
};
export default defineConfig({
  base: './', // works under a GitHub Pages sub-path
  plugins: [saveTracks],
  build: { target: 'es2022', chunkSizeWarningLimit: 4000, rollupOptions: { input: { main: 'index.html', debug: 'debug.html' } } }, // editor.html is left out on purpose
  server: { port: 5199, strictPort: true, watch: { ignored: ['**/tracks/*.json', '!**/src/race/tracks/*.json'] } },
});
