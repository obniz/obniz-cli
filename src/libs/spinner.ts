import { chalkStderr as chalk } from "chalk";
import ora from "ora";

export interface Spinner {
  text: string;
  succeed(text?: string): unknown;
  fail(text?: string): unknown;
}

/** Shows on stderr what is going on: moving in a terminal, one line for each step elsewhere. */
export const startSpinner = (text: string): Spinner =>
  process.stderr.isTTY
    ? // By default ora takes over stdin, and Ctrl+C does nothing while it runs.
      ora({ text, discardStdin: false }).start()
    : new PlainSpinner(text);

class PlainSpinner implements Spinner {
  constructor(text: string) {
    this.text = text;
  }

  set text(text: string) {
    this.info(text);
  }

  succeed(text?: string) {
    if (text) this.info(text);
  }

  fail(text?: string) {
    console.error(`${chalk.red("fail:")} ${text ?? ""}`);
  }

  private info(text: string) {
    if (text) console.error(`${chalk.green("info:")} ${text}`);
  }
}
