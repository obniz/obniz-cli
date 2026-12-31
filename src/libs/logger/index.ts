import { SimpleLogger } from "./simpleLogger.js";

export interface StepLogger {
  updateStatus(message: string): void;
  finish(message?: string): void;
  failed(message?: string): void;
}

export interface Logger {
  log(...args: unknown[]): void;
  step(stepName: string): StepLogger;
  debug(...args: unknown[]): void;
  error(...args: unknown[]): void;
}

let logger: Logger | null = null;

export function setLogger(next: Logger) {
  logger = next;
}

export function getLogger(): Logger {
  return (logger ??= new SimpleLogger());
}
