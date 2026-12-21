import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Local pca-os clinical-core backend. In production the kiosk talks to the
// deployed API directly via VITE_API_BASE_URL instead of this dev proxy.
const API_PROXY_TARGET =
  process.env.API_PROXY_TARGET ?? process.env.VITE_API_PROXY_TARGET ?? 'http://127.0.0.1:7005';

const apiProxy = {
  '/api': {
    target: API_PROXY_TARGET,
    changeOrigin: true,
    timeout: 180000,
    proxyTimeout: 180000,
  },
};

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
    proxy: apiProxy,
  },
  preview: {
    proxy: apiProxy,
  },
});
