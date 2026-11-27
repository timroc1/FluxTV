import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Samsung Tizen TV build configuration:
 * - Emits flat files directly into ../tizen/dist root (fluxtv-tizen.js, style.css, logo.png)
 *   so there are ZERO subdirectories in the .wgt archive (prevents Windows backslash ZIP issues on Linux/Tizen).
 * - Classic IIFE bundle targeted to Chrome 56 / Tizen 4.0+.
 */
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: '../tizen/dist',
    emptyOutDir: true,
    target: 'chrome56',
    cssCodeSplit: false,
    modulePreload: false,
    rollupOptions: {
      output: {
        format: 'iife',
        name: 'FluxTVApp',
        inlineDynamicImports: true,
        entryFileNames: 'fluxtv-tizen.js',
        assetFileNames: '[name][extname]'
      }
    }
  }
});
