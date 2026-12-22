import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "./src"),
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    // The forks pool can time out spawning workers on slow/network filesystems;
    // threads reuse workers reliably and cut per-file startup cost.
    pool: "threads",
    // This host is memory-constrained (~5 GB), so one worker avoids OOM timeouts.
    maxWorkers: 1,
  },
});
