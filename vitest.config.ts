import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    // The simulated device takes as long as a real one to restart, so most tests only wait. On Windows
    // in the CI, some of them have needed 45 seconds.
    testTimeout: 120 * 1000,
    maxConcurrency: 16,
  },
});
