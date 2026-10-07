import { defineConfig } from 'vite';

export default defineConfig({
  server: { port: 5287, strictPort: true, host: true },
  preview: { port: 5288, strictPort: true, host: true },
  build: { chunkSizeWarningLimit: 800 },
});
