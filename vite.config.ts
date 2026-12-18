import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(() => ({
  // Project site на GitHub Pages живёт по адресу /<repo>/, поэтому в CI собираем с base.
  // Локально и в превью — корень, чтобы ничего не ломалось.
  base: process.env.GITHUB_ACTIONS || process.env.PAGES_BASE ? (process.env.PAGES_BASE || '/VIAZoner/') : '/',
  server: {
    port: 3000,
    host: '0.0.0.0',
    allowedHosts: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
      },
    },
  },
  preview: {
    port: 3000,
    host: '0.0.0.0',
    allowedHosts: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
      },
    },
  },
  plugins: [react()],
  optimizeDeps: {
    // тяжёлые зависимости игры пре-бандлим сразу, чтобы первый заход в игру не «подвисал»
    include: ['three', '@dimforge/rapier3d-compat'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    outDir: 'dist',
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, 'index.html'),
        game: path.resolve(__dirname, 'game.html'),
      },
    },
  },
}));
