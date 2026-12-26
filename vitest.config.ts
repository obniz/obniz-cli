import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    // The simulated device takes as long as a real one to restart, so most tests only wait.
    testTimeout: 60 * 1000,
    maxConcurrency: 16,
  },
});
