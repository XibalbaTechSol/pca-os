import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Local Agent Engine stack (the orchestration engine behind the playground UI).
// The playground port is remapped when 3000 is taken, so check `agentengine dev status`.
const AGENT_STACK_URL = process.env.AGENT_STACK_URL ?? 'http://127.0.0.1:3002';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
    proxy: {
      // Same-origin proxy for the Nurse Rachel copilot: /agent-api/api/invoke
      // -> <agent stack>/api/invoke. Avoids CORS, which the runtime denies by
      // default.
      '/agent-api': {
        target: AGENT_STACK_URL,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/agent-api/, ''),
      },
    },
  },
});
