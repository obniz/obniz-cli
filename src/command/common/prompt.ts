import { CliError, ExitCode } from "../../errors.js";

/** Whether there is someone who can answer a question. */
export const canAsk = () =>
  Boolean(process.stdin.isTTY && process.stdout.isTTY);

// The prompts are loaded only when they are needed: most runs ask nothing.

export async function select<Value>(options: {
  message: string;
  choices: { name: string; value: Value }[];
  default?: Value;
}): Promise<Value> {
  const { default: ask } = await import("@inquirer/select");
  return await ask(options);
}

export async function input(message: string): Promise<string> {
  const { default: ask } = await import("@inquirer/input");
  return await ask({ message });
}

/** Goes on only if the user agrees. */
export async function confirm(question: string): Promise<void> {
  if (!canAsk()) {
    throw new CliError(
      `${question} Nobody can answer here: add --yes to do it.`,
      ExitCode.Usage,
    );
  }
  const agreed = await select({
    message: question,
    choices: [
      { name: "No", value: false },
      { name: "Yes", value: true },
    ],
  });
  if (!agreed) throw new CliError("Canceled.", ExitCode.Canceled);
}
