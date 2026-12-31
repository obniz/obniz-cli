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
