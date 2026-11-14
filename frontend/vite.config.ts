import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const directory = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(directory, './src') } },
  server: {
    // Optional HMR mode. The Worker remains the API and OAuth origin at :8787.
    proxy: { '/api': { target: 'http://localhost:8787', changeOrigin: true } },
  },
  build: {
    // Static output is served by the Phase 3 Worker's ASSETS binding.
    outDir: '../worker/public',
    emptyOutDir: true,
  },
});
