import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Local Agent Engine stack (the orchestration engine behind the playground UI).
// Default points to the live nurse-rachel-agent-ui container on port 3002.
const AGENT_STACK_URL = process.env.AGENT_STACK_URL ?? 'http://127.0.0.1:3002';

const agentProxy = {
  '/agent-api': {
    target: AGENT_STACK_URL,
    changeOrigin: true,
    timeout: 360000,
    proxyTimeout: 360000,
    rewrite: (path: string) => path.replace(/^\/agent-api/, ''),
  },
};

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
    proxy: agentProxy,
  },
  preview: {
    proxy: agentProxy,
  },
});
