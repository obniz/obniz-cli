import { availableParallelism } from "node:os";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    // The simulated device takes as long as a real one to restart, so most tests only wait. On Windows
    // in the CI, some of them have needed 45 seconds.
    testTimeout: 120 * 1000,
    // Every test starts the program. With too many at once, one of them can stand still for seconds,
    // and esptool-js gives up when the device does not answer within 3 seconds.
    maxConcurrency: availableParallelism(),
  },
});
