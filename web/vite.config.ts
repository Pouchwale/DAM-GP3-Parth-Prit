/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

// The dashboard is built once and served by the FastAPI app as static files (web/dist), so it
// calls the API on the same origin. In dev, /api is proxied to the API (VITE_API_PROXY).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    server: {
      host: true,
      port: 5173,
      proxy: {
        '/api': { target: env.VITE_API_PROXY || 'http://127.0.0.1:8000', changeOrigin: true },
      },
    },
    build: {
      outDir: 'dist',
      assetsInlineLimit: 0,
      // Served from the LAN server, not the internet: one ~750 KB bundle loads in well under a second.
      chunkSizeWarningLimit: 900,
    },
    test: {
      include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    },
  };
});
