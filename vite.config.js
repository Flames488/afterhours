import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

function offlineAppPlugin() {
  return {
    name: 'afterhours-offline-app',
    apply: 'build',
    generateBundle(_options, bundle) {
      const assets = Object.keys(bundle).filter(file => {
        const output = bundle[file];
        return output.type === 'chunk' || /\.(css|png|svg|woff2?)$/i.test(file);
      });
      const versionHash = createHash('sha256');
      for (const [file, output] of Object.entries(bundle).sort(([a], [b]) => a.localeCompare(b))) {
        versionHash.update(file);
        versionHash.update(output.type === 'chunk' ? output.code : output.source);
      }
      for (const file of [
        './src/service-worker.js',
        './public/manifest.webmanifest',
        './public/icons/afterhours.svg',
        './public/icons/afterhours-192.png',
        './public/icons/afterhours-512.png',
        './public/icons/apple-touch-icon.png',
      ]) {
        versionHash.update(readFileSync(new URL(file, import.meta.url)));
      }
      const version = versionHash.digest('hex').slice(0, 12);
      const precache = [
        '/',
        '/index.html',
        '/manifest.webmanifest',
        '/icons/afterhours.svg',
        '/icons/afterhours-192.png',
        '/icons/afterhours-512.png',
        '/icons/apple-touch-icon.png',
        ...assets.map(file => `/${file}`),
      ];
      const template = readFileSync(new URL('./src/service-worker.js', import.meta.url), 'utf8');
      const worker = template
        .replace('__CACHE_NAME__', JSON.stringify(`afterhours-static-${version}`))
        .replace('__PRECACHE_URLS__', JSON.stringify([...new Set(precache)]));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: worker });
    },
  };
}

export default defineConfig({
  plugins: [react(), offlineAppPlugin()],
  server: { host: '0.0.0.0' },
});
