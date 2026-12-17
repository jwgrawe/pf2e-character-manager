import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const host = process.env['TAURI_DEV_HOST'];

// https://vite.dev/config/ — options tailored for `tauri dev` / `tauri build` (fixed port, no screen clearing).
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  // The engine worker uses dynamic imports, which need ES module workers.
  worker: { format: 'es' },
  build: {
    target: ['es2023', 'chrome120', 'safari17'],
    chunkSizeWarningLimit: 4096,
  },
  server: {
    port: 1420,
    strictPort: true,
    host: host ?? false,
    ...(host === undefined ? {} : { hmr: { protocol: 'ws', host, port: 1421 } }),
    watch: { ignored: ['**/src-tauri/**'] },
    // The About screen imports the repository's licence and notice files.
    fs: { allow: [repoRoot] },
  },
});
