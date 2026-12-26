import { Command as Program, Option } from "commander";
import { type Command, flags } from "./command/define.js";
import { commands } from "./command/index.js";
import { CliError, ExitCode } from "./errors.js";
import { setLogger } from "./libs/logger/index.js";
import { SimpleLogger } from "./libs/logger/simpleLogger.js";
import { version } from "./libs/version.js";

const BANNER = String.raw`
       _           _               _ _
  ___ | |__  _ __ (_)____      ___| (_)
 / _ \| '_ \| '_ \| |_  /____ / __| | |
| (_) | |_) | | | | |/ /_____| (__| | |
 \___/|_.__/|_| |_|_/___|     \___|_|_|
`;

const NOTES = `
Run "obniz-cli <command> --help" to see the options of a command.

Environment variables:
  OBNIZ_TOKEN  API key to use instead of the sign-in

Exit codes:
  0  success
  1  something went wrong
  2  wrong option or missing value
  3  not signed in, or no permission
  4  not found`;

export async function runProgram(argv: string[]): Promise<void> {
  const args = normalize(argv);
  await buildProgram().parseAsync(args.length ? args : ["--help"], {
    from: "user",
  });
}

export function buildProgram(): Program {
  const program = new Program("obniz-cli")
    .description("CLI to interact with obniz devices and obniz Cloud.")
    .usage("<command> [options]")
    .version(`version ${version}`, "-v, --version", "show the version")
    .helpOption("-h, --help", "show help")
    .helpCommand(false)
    .configureHelp({ subcommandTerm: (sub) => sub.name() })
    .addHelpText("before", BANNER)
    .addHelpText("after", NOTES)
    .enablePositionalOptions()
    .exitOverride();
  for (const command of commands) addCommand(program, command);
  return program;
}

function addCommand(program: Program, command: Command) {
  const sub = program
    .command(command.name)
    .helpGroup(command.group)
    .summary(command.summary)
    .description(command.description ?? command.summary);

  const all = Object.values(command.options).map((schema) => flags.get(schema));
  for (const flag of all) {
    if (!flag) throw new Error(`An option of ${command.name} has no flag`);
    const option = new Option(flag.flags, flag.help);
    if (flag.hidden) option.hideHelp();
    sub.addOption(flag.group ? option.helpGroup(flag.group) : option);
  }
  sub
    .option("--debug", "show details, such as the data on the serial port")
    .addOption(new Option("--debugserial", "same as --debug").hideHelp());
  // -h is the hardware in some commands.
  const short = all.some((flag) => flag?.flags.startsWith("-h,")) ? "" : "-h, ";
  sub.helpOption(`${short}--help`, "show help");

  sub.action(async ({ debug, debugserial, ...options }) => {
    if (debug || debugserial) {
      setLogger(new SimpleLogger(SimpleLogger.LEVEL_DEBUG));
    }
    for (const [name, value] of Object.entries(options)) {
      // Mostly an unset variable in a script, as in --config "$CONFIG". Going on without the
      // option would silently do something else.
      if (value === "" && name !== "description") {
        throw new CliError(`--${name}: must not be empty`, ExitCode.Usage);
      }
    }
    await command.execute(options);
  });
}

/** Turns spellings that earlier versions accepted into the ones that commander knows. */
function normalize(argv: string[]): string[] {
  // -p=AUTO
  const args = argv.flatMap((arg) => {
    const short = /^(-[a-zA-Z])=(.*)$/s.exec(arg);
    return short ? [short[1], short[2]] : [arg];
  });
  if (args[0] === "help") return [...args.slice(1), "--help"];
  // Options before the command: obniz-cli --token xxx os:list
  const index = args.findIndex((arg) => commands.some((c) => c.name === arg));
  if (index < 1) return args;
  return [args[index], ...args.slice(0, index), ...args.slice(index + 1)];
}
