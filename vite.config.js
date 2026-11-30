import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative base './' ensures the app works both locally and on any GitHub Pages subpath (/repo-name/)
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
