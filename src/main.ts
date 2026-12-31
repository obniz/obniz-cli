import { chalkStderr } from "chalk";
import { CommanderError } from "commander";
import { CliError, ExitCode } from "./errors.js";
import { runProgram } from "./program.js";

/** Runs one command line and returns its exit code. */
export async function main(argv: string[]): Promise<ExitCode> {
  // When the reader has gone away, as in "obniz-cli os:flash | grep -m1 Connected", the work goes
  // on: a device must not be left half written.
  for (const stream of [process.stdout, process.stderr]) {
    stream.on("error", (error: NodeJS.ErrnoException) => {
      if (error.code !== "EPIPE") process.exit(ExitCode.Failure);
    });
  }

  try {
    await runProgram(argv);
    return ExitCode.Ok;
  } catch (error) {
    if (error instanceof CommanderError) {
      // Help and version also arrive here. Commander has already written the message.
      return error.exitCode === 0 ? ExitCode.Ok : ExitCode.Usage;
    }
    if (error instanceof Error && error.name === "ExitPromptError") {
      console.error("Canceled.");
      return ExitCode.Canceled;
    }
    const debug = argv.includes("--debug") || argv.includes("--debugserial");
    console.error(chalkStderr.red(`error: ${describe(error, debug)}`));
    return error instanceof CliError ? error.exitCode : ExitCode.Failure;
  }
}

function describe(error: unknown, debug: boolean): string {
  if (!(error instanceof Error)) return String(error);
  if (!debug) return error.message;
  const cause = error.cause
    ? `\ncaused by: ${describe(error.cause, true)}`
    : "";
  return `${error.stack ?? error.message}${cause}`;
}
