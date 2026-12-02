import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import darkTheme from './dark-theme-plugin.js';
// API_TARGET lets a local preview use another server, e.g. API_TARGET=https://raiyaniagroseeds.onrender.com
const target = process.env.API_TARGET || 'http://127.0.0.1:5000';
const forward = { target, changeOrigin: true };
const proxy = { '/api': forward, '/uploads': forward, '/health': forward, '/sitemap.xml': forward };
export default defineConfig({
  plugins: [react()],
  // Generates the dark theme from the light CSS (see dark-theme-plugin.js).
  css: { postcss: { plugins: [darkTheme()] } },
  server: { proxy },
  preview: { proxy },
  build: {
    // Keep React and the router in their own long-lived file: it stays cached between shop updates.
    rollupOptions: { output: { manualChunks: id => /node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom|@remix-run)[\\/]/.test(id) ? 'react' : undefined } },
  },
});
