import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Samsung Tizen TV build configuration:
 * - Outputs a classic IIFE bundle (NO <script type="module">, NO crossorigin)
 *   because Tizen WebEngine blocks ES modules over file:// due to CORS origin 'null'.
 * - Targets Chrome 56 / Tizen 4.0+ so 2018-2026 Samsung Smart TVs run without SyntaxErrors.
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
        entryFileNames: 'assets/fluxtv-tizen.js',
        assetFileNames: 'assets/[name][extname]'
      }
    }
  }
});
