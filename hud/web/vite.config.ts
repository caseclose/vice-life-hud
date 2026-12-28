import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const beijingNow = new Date(Date.now() + 8 * 3600 * 1000);
const buildTime = `${beijingNow.getUTCFullYear()}-${String(beijingNow.getUTCMonth() + 1).padStart(2, '0')}-${String(
  beijingNow.getUTCDate()
).padStart(2, '0')} ${String(beijingNow.getUTCHours()).padStart(2, '0')}:${String(
  beijingNow.getUTCMinutes()
).padStart(2, '0')}`;

export default defineConfig({
  base: process.env.VITE_BASE || '/',
  plugins: [react()],
  define: {
    __HUD_BUILD_TIME__: JSON.stringify(buildTime),
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8765',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
