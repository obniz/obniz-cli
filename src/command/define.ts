import { z } from "zod";
import { CliError, ExitCode } from "../errors.js";
import { confirm } from "./common/prompt.js";
import { forEachDevice } from "./common/several.js";

/** How an option or an argument looks on the command line. */
export interface Flag {
  /**
   * An option, as in "-p, --port <path>". Its long name must be the key of the option in the
   * command. Or an argument, as in "<obnizID>", or "[url]" for one that can be left out.
   */
  flags: string;
  help: string;
  /** Heading in the help text. */
  group?: string;
  /** Accepted, but not shown in the help text. */
  hidden?: boolean;
  /** Can be given more than once. The command gets a list. */
  repeatable?: boolean;
  /** The command line also takes a list here, and runs the command with each of them. */
  several?: boolean;
  /** Mostly an empty value is an unset variable in a script, so it is refused without this. */
  emptyAllowed?: boolean;
}

export const flags = z.registry<Flag>();

export const option = <Schema extends z.ZodType>(
  flag: Flag,
  schema: Schema,
): Schema => {
  flags.add(schema, flag);
  return schema;
};

export const isArgument = (flag: Flag) => /^[<[]/.test(flag.flags);

/** What the user calls it: "--port", "<obnizID>". */
export const nameOf = (flag: Flag) =>
  /--[\w-]+/.exec(flag.flags)?.[0] ?? flag.flags;

export const jsonOption = {
  json: option(
    { flags: "--json", help: "print the result as JSON" },
    z.boolean().default(false),
  ),
};

const yesOption = {
  yes: option(
    { flags: "-y, --yes", help: "do it without asking" },
    z.boolean().optional(),
  ),
};

/** Names of the options with one letter, which execute() accepts as well. */
type ShortName = "b" | "c" | "d" | "h" | "i" | "o" | "p" | "r" | "v";

/** What a program gives to execute() of a command. */
export type CommandArgs<Command extends { options: z.ZodRawShape }> = Partial<
  z.input<z.ZodObject<Command["options"]>>
> & { [Name in ShortName]?: string };

interface CommandSpec<Options extends z.ZodRawShape, Result> {
  /** The words on the command line: "os flash". */
  name: string;
  /** How earlier versions spelled it: "os:flash". It still works. */
  formerName?: string;
  /** One line in the list of commands. */
  summary: string;
  /** Text at the top of the command's own help. The summary is used without it. */
  description?: string;
  group: string;
  options: Options;
  /** For what cannot be undone: asked before run(), unless --yes is given. */
  question?(options: z.output<z.ZodObject<Options>>): string;
  /** Does the work. What goes on in the meantime belongs on stderr. */
  run(
    options: z.output<z.ZodObject<Options>>,
    signal?: AbortSignal,
  ): Promise<Result>;
  /** Shows the result to people. A command that has it also has the option --json. */
  show?(result: Result): void;
}

/**
 * Defines a command once for both users of it: the command line, and programs that import this
 * package and call `execute()` with the names of the options.
 */
export function defineCommand<Options extends z.ZodRawShape, Result>(
  spec: CommandSpec<Options, Result>,
) {
  const options: Options = {
    ...spec.options,
    ...(spec.show && jsonOption),
    ...(spec.question && yesOption),
  };
  const schema = z.object(options);
  const flagOf = (name: PropertyKey) =>
    flags.get(options[name as string] as z.ZodType);
  const longNames = new Map(
    Object.keys(options).map((name) => [
      /^-(\w),/.exec(flagOf(name)?.flags ?? "")?.[1],
      name,
    ]),
  );
  type Input = { [Name in keyof Options]?: unknown } & Record<string, unknown>;

  const parse = (input: Input) => {
    const given = Object.entries(input)
      .map(([name, value]) => [longNames.get(name) ?? name, value] as const)
      .filter(([, value]) => value != null && value !== "");
    const parsed = schema.safeParse(Object.fromEntries(given));
    if (!parsed.success) {
      const messages = parsed.error.issues.map((issue) => {
        const flag = flagOf(issue.path[0]);
        return `${flag ? nameOf(flag) : issue.path.join(".")}: ${issue.message}`;
      });
      throw new CliError(messages.join("\n"), ExitCode.Usage);
    }
    const { json, yes } = parsed.data as { json?: boolean; yes?: boolean };
    // Without the options that were added above.
    const own = Object.fromEntries(
      Object.entries(parsed.data).filter(([name]) => name in spec.options),
    ) as typeof parsed.data;
    return {
      own,
      isJson: Boolean(json && spec.show),
      // Only the command line says "no" here. A program that calls execute() has decided.
      isAsked: spec.question && yes === false,
    };
  };

  return {
    ...spec,
    options,
    async execute(input: Input, signal?: AbortSignal): Promise<Result> {
      const { own, isJson, isAsked } = parse(input);
      if (isAsked) await confirm(spec.question!(own));
      const result = await spec.run(own, signal);
      if (isJson) printJson(result);
      else spec.show?.(result);
      return result;
    },
    /** Does the same with several devices. */
    async executeForEach(ids: string[], input: Input): Promise<void> {
      const { own, isJson, isAsked } = parse({ ...input, id: ids[0] });
      const names = `${ids.length} devices (${ids.join(", ")})`;
      if (isAsked) await confirm(spec.question!({ ...own, id: names }));
      const results = await forEachDevice(ids, {
        run: (id) => spec.run({ ...own, id }),
        show: isJson ? () => {} : (result) => spec.show?.(result),
      });
      if (isJson) printJson(results.all);
      if (results.failure) throw results.failure;
    },
  };
}

export const printJson = (value: unknown) =>
  console.log(JSON.stringify(value, null, 2));

export type Command = Omit<
  ReturnType<typeof defineCommand<z.ZodRawShape, unknown>>,
  "run" | "show" | "question"
> & { question?: unknown };
