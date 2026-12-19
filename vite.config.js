import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.BASE_URL || '/',
  clearScreen: false,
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
