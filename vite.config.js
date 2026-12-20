import { defineConfig } from 'vite';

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

export default defineConfig({
  base: process.env.BASE_URL || '/',
  clearScreen: false,
  plugins: [stripPublicVendorImportQuery()],
  server: {
    port: 3000,
    strictPort: true,
    open: !process.env.TAURI_ENV_PLATFORM
  },
  build: {
    target: 'esnext',
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      external: [
        '/vendor/plantuml/plantuml.js'
      ]
    }
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.{js,ts}']
  }
});
