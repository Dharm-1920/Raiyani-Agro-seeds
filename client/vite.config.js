import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import darkTheme from './dark-theme-plugin.js';
export default defineConfig({
  plugins: [react()],
  // Generates the dark theme from the light CSS (see dark-theme-plugin.js).
  css: { postcss: { plugins: [darkTheme()] } },
  server: { proxy: { '/api': 'http://127.0.0.1:5000', '/uploads': 'http://127.0.0.1:5000' } },
});
