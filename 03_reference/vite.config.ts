import { defineConfig } from 'vite';

// Relative base so the built dist/ works from any sub-path (local preview, GitHub Pages, file server).
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 900,
  },
});
