import type { Logger, StepLogger } from "./index.js";

/** Writes progress to stdout, and errors and details to stderr. */
export class SimpleLogger implements Logger {
  static LEVEL_ERROR = 100;
  static LEVEL_LOG = 200;
  static LEVEL_DEBUG = 300;
  private currentStep: SimpleStepLogger | null = null;

  constructor(private level: number = SimpleLogger.LEVEL_LOG) {}

  log(...args: unknown[]) {
    if (this.level >= SimpleLogger.LEVEL_LOG) console.log(...args);
  }

  debug(...args: unknown[]) {
    if (this.level >= SimpleLogger.LEVEL_DEBUG) {
      console.error(...args.map(readable));
    }
  }

  error(...args: unknown[]) {
    if (this.level >= SimpleLogger.LEVEL_ERROR) {
      console.error(...args.map(readable));
    }
  }

  step(stepName: string): StepLogger {
    if (this.currentStep && !this.currentStep.isFinished) {
      this.currentStep.finish();
    }
    this.currentStep = new SimpleStepLogger(this, stepName);
    return this.currentStep;
  }
}

class SimpleStepLogger implements StepLogger {
  isFinished = false;

  constructor(
    private logger: Logger,
    private stepName: string,
  ) {}

  updateStatus(message: string) {
    this.logger.log(`${this.stepName} :  ${message}`);
  }

  finish(message?: string) {
    this.logger.log(`${this.stepName} :  ${message || "finish"}`);
    this.isFinished = true;
  }

  failed(message?: string) {
    this.logger.error(`${this.stepName} :  ${message || "failed"}`);
    this.isFinished = true;
  }
}

/** Bytes as hex, everything else as it is. */
function readable(value: unknown): unknown {
  return value instanceof Uint8Array
    ? Buffer.from(value).toString("hex")
    : value;
}
