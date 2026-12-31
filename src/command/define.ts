import { z } from "zod";
import { CliError, ExitCode } from "../errors.js";

/** How an option looks on the command line. */
export interface Flag {
  /** e.g. "-p, --port <path>". The long name must be the key of the option in the command. */
  flags: string;
  help: string;
  /** Heading in the help text. */
  group?: string;
  /** Accepted, but not shown in the help text. */
  hidden?: boolean;
}

export const flags = z.registry<Flag>();

export const option = <Schema extends z.ZodType>(
  flag: Flag,
  schema: Schema,
): Schema => {
  flags.add(schema, flag);
  return schema;
};

/** Names of the options with one letter, which execute() accepts as well. */
type ShortName = "b" | "c" | "d" | "h" | "i" | "o" | "p" | "r" | "v";

/** What a program gives to execute() of a command. */
export type CommandArgs<Command extends { options: z.ZodRawShape }> = Partial<
  z.input<z.ZodObject<Command["options"]>>
> & { [Name in ShortName]?: string };

interface CommandSpec<Options extends z.ZodRawShape> {
  name: string;
  /** One line in the list of commands. */
  summary: string;
  /** Text at the top of the command's own help. The summary is used without it. */
  description?: string;
  group: string;
  options: Options;
  run(
    options: z.output<z.ZodObject<Options>>,
    signal?: AbortSignal,
  ): Promise<unknown>;
}

/**
 * Defines a command once for both users of it: the command line, and programs that import this
 * package and call `execute()` with the names of the options.
 */
export function defineCommand<Options extends z.ZodRawShape>(
  spec: CommandSpec<Options>,
) {
  const schema = z.object(spec.options);
  const longNames = new Map(
    Object.entries(spec.options).map(([name, option]) => [
      /^-(\w),/.exec(flags.get(option as z.ZodType)?.flags ?? "")?.[1],
      name,
    ]),
  );
  return {
    ...spec,
    async execute(
      input: { [Name in keyof Options]?: unknown } & Record<string, unknown>,
      signal?: AbortSignal,
    ): Promise<void> {
      const given = Object.entries(input)
        .filter(([, value]) => value != null && value !== "")
        .map(([name, value]) => [longNames.get(name) ?? name, value]);
      const parsed = schema.safeParse(Object.fromEntries(given));
      if (!parsed.success) {
        const messages = parsed.error.issues.map(
          (issue) => `--${issue.path.join(".")}: ${issue.message}`,
        );
        throw new CliError(messages.join("\n"), ExitCode.Usage);
      }
      await spec.run(parsed.data, signal);
    },
  };
}

export type Command = Omit<
  ReturnType<typeof defineCommand<z.ZodRawShape>>,
  "run"
>;
