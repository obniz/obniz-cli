import type { Logger } from "./index.js";

/** Passes everything on as details, for libraries that say more than a user wants to read. */
export class DebugLogger {
  constructor(private logger: Logger) {}

  log(...args: unknown[]) {
    this.logger.debug(...args);
  }

  debug(...args: unknown[]) {
    this.logger.debug(...args);
  }

  error(...args: unknown[]) {
    this.logger.debug(...args);
  }
}
