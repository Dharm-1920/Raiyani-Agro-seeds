import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import darkTheme from './dark-theme-plugin.js';
// API_TARGET lets a local preview use another server, e.g. API_TARGET=https://raiyaniagroseeds.onrender.com
const target = process.env.API_TARGET || 'http://127.0.0.1:5000';
const proxy = { '/api': { target, changeOrigin: true }, '/uploads': { target, changeOrigin: true } };
export default defineConfig({
  plugins: [react()],
  // Generates the dark theme from the light CSS (see dark-theme-plugin.js).
  css: { postcss: { plugins: [darkTheme()] } },
  server: { proxy },
  preview: { proxy },
});
