/** Exit codes of the command line. Scripts depend on them and the README lists them: keep them stable. */
export const ExitCode = {
  Ok: 0,
  /** Something went wrong. */
  Failure: 1,
  /** The command was called in a wrong way: unknown option, missing value, unreadable file. */
  Usage: 2,
  /** Not signed in, or the sign-in or API key does not have the permission. */
  Auth: 3,
  /** The device, serial port, operation, ... does not exist. */
  NotFound: 4,
  /** The device is not connected to obniz Cloud. */
  Offline: 5,
  /** What was waited for did not happen in time. */
  Timeout: 6,
  /** Another program is connected to the device, and it does not take more connections. */
  InUse: 7,
  /** Ctrl+C in a prompt. */
  Canceled: 130,
} as const;

export type ExitCode = (typeof ExitCode)[keyof typeof ExitCode];

/** An error whose message is written for the user. */
export class CliError extends Error {
  constructor(
    message: string,
    readonly exitCode: ExitCode = ExitCode.Failure,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "CliError";
  }
}
