import { defineConfig } from 'vite';
import { resolve } from 'path';

// Dedicated Vite build configuration for extension runtime scripts.
// Isolating these compiles content.js, background.js, and injected.js as
// fully self-contained files, preventing Rollup from creating shared chunks 
// with ES module import statements that fail inside isolated browser environments.
export default defineConfig({
  resolve: {
    alias: {
      '@': resolve(__dirname, './src'),
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: false, // Crucial: do not clear the dist folder so we retain popup and sidepanel!
    rollupOptions: {
      input: {
        background: resolve(__dirname, 'src/background/index.ts'),
        content: resolve(__dirname, 'src/content/index.ts'),
        injected: resolve(__dirname, 'src/injected/index.ts'),
      },
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash].[ext]',
      },
    },
  },
});
