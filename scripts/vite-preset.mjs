import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Vite 8 injects `?import` into dynamic imports during dev, even when the
 * import is marked with `/* @vite-ignore *\/` (as in diagram-processor's
 * runtime PlantUML URL). Vite then refuses to transform JS files inside
 * `public/`, breaking `/vendor/plantuml/plantuml.js` in dev only. Strip the
 * injected query for those static vendor modules so they are served as-is.
 */
function stripPublicVendorImportQuery() {
  return {
    name: 'spectre-strip-public-vendor-import-query',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (req.url) {
          const [pathname, query] = req.url.split('?');
          if (pathname.includes('/vendor/plantuml/') && query) {
            const params = query.split('&').filter((param) => param && param !== 'import');
            req.url = params.length > 0 ? `${pathname}?${params.join('&')}` : pathname;
          }
        }
        next();
      });
    }
  };
}

export function createSpectreAppConfig(appRoot) {
  return defineConfig({
    root: appRoot,
    base: process.env.BASE_URL || '/',
    clearScreen: false,
    cacheDir: path.join(repoRoot, '.cache', 'vite', path.basename(path.resolve(appRoot))),
    publicDir: path.join(repoRoot, 'packages/assets/public'),
    plugins: [stripPublicVendorImportQuery()],
    server: {
      port: 3000,
      strictPort: true,
      open: !process.env.TAURI_ENV_PLATFORM
    },
    build: {
      target: 'esnext',
      outDir: path.join(appRoot, 'dist'),
      emptyOutDir: true,
      rollupOptions: {
        external: ['/vendor/plantuml/plantuml.js']
      }
    }
  });
}
