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
 * package and call `execute()` with the long names of the options.
 */
export function defineCommand<Options extends z.ZodRawShape>(
  spec: CommandSpec<Options>,
) {
  const schema = z.object(spec.options);
  return {
    ...spec,
    async execute(
      input: { [Name in keyof Options]?: unknown } & Record<string, unknown>,
      signal?: AbortSignal,
    ): Promise<void> {
      const given = Object.entries(input).filter(
        ([, value]) => value !== null && value !== "",
      );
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
