import { Argument, Command as Program, Help, Option } from "commander";
import { isList, readIds } from "./command/common/several.js";
import { type Command, flags, isArgument, nameOf } from "./command/define.js";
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
Run "obniz <command> --help" to see the options of a command.

Results are written to stdout, everything else to stderr. With --json, stdout is JSON.

Most commands for a device also take several of them:
  obniz device reboot 1234-5678,8765-4321
  obniz device list --online --ids | obniz device ota - --yes

Environment variables:
  OBNIZ_TOKEN  API key to use instead of the sign-in

Exit codes:
  0  success
  1  something went wrong
  2  wrong option or missing value
  3  not signed in, or no permission
  4  not found
  5  the device is offline
  6  time is up
  7  the device is in use by another program`;

export async function runProgram(argv: string[]): Promise<void> {
  const args = normalize(argv);
  await buildProgram().parseAsync(args.length ? args : ["--help"], {
    from: "user",
  });
}

export function buildProgram(): Program {
  const program = new Program("obniz")
    .description("CLI to interact with obniz devices and obniz Cloud.")
    .usage("<command> [options]")
    .version(`version ${version}`, "-v, --version", "show the version")
    .helpOption("-h, --help", "show help")
    .helpCommand(false)
    .configureHelp({
      // In the order of the commands. By default, those with one word come first.
      groupItems: (_, items, getGroup) =>
        Help.prototype.groupItems(items, items, getGroup),
      // The full name of every command at once, instead of one word after the other.
      subcommandTerm: (sub) =>
        sub.parent?.parent ? `${sub.parent.name()} ${sub.name()}` : sub.name(),
      formatHelp(shown, helper) {
        const visibleCommands = ({ commands }: Program): Program[] =>
          commands.flatMap((sub) =>
            sub.commands.length ? visibleCommands(sub) : [sub],
          );
        const all = Object.assign(Object.create(helper), { visibleCommands });
        return Help.prototype.formatHelp.call(this, shown, all);
      },
    })
    .addHelpText("before", BANNER)
    .addHelpText("after", NOTES)
    .enablePositionalOptions()
    .exitOverride();
  for (const command of commands) addCommand(program, command);
  return program;
}

function addCommand(program: Program, command: Command) {
  const [noun, verb] = command.name.split(" ");
  const parent = !verb
    ? program
    : (program.commands.find((sub) => sub.name() === noun) ??
      program.command(noun).usage("<command> [options]"));
  const sub = parent
    .command(verb ?? noun)
    .helpGroup(command.group)
    .summary(command.summary)
    .description(command.description ?? command.summary);

  const all = Object.entries(command.options).map(([key, schema]) => {
    const flag = flags.get(schema);
    if (!flag) throw new Error(`${key} of ${command.name} has no flag`);
    return { key, ...flag };
  });
  const args = all.filter(isArgument);
  for (const { flags, help } of args) {
    sub.addArgument(new Argument(flags, help));
  }
  for (const flag of all.filter((flag) => !isArgument(flag))) {
    const option = new Option(flag.flags, flag.help);
    if (flag.hidden) option.hideHelp();
    if (flag.repeatable) {
      option.argParser((value, list: string[] = []) => [...list, value]);
    }
    sub.addOption(flag.group ? option.helpGroup(flag.group) : option);
  }
  sub
    .option("--debug", "show details, such as the data on the serial port")
    .addOption(new Option("--debugserial", "same as --debug").hideHelp());
  // -h is the hardware in some commands.
  const short = all.some(({ flags }) => flags.startsWith("-h,")) ? "" : "-h, ";
  sub.helpOption(`${short}--help`, "show help");

  sub.action(async () => {
    const { debug, debugserial, ...options } = sub.opts();
    if (debug || debugserial) {
      setLogger(new SimpleLogger(SimpleLogger.LEVEL_DEBUG));
    }
    args.forEach(({ key }, index) => {
      options[key] = sub.processedArgs[index];
    });
    for (const flag of all) {
      // Mostly an unset variable in a script, as in --config "$CONFIG". Going on without the
      // option would silently do something else.
      if ([options[flag.key]].flat().includes("") && !flag.emptyAllowed) {
        throw new CliError(
          `${nameOf(flag)}: must not be empty`,
          ExitCode.Usage,
        );
      }
    }
    const input = { yes: false, ...options };
    const several = args.find((flag) => flag.several);
    const given = several && options[several.key];
    if (!given || !isList(given)) return void (await command.execute(input));
    const ids = await readIds(given, command.options[several.key]);
    await command.executeForEach(ids, input);
  });
}

/** Turns spellings that earlier versions accepted into the ones that commander knows. */
function normalize(argv: string[]): string[] {
  // -p=AUTO
  let args = argv.flatMap((arg) => {
    const short = /^(-[a-zA-Z])=(.*)$/s.exec(arg);
    return short ? [short[1], short[2]] : [arg];
  });
  if (args[0] === "help") args = [...args.slice(1), "--help"];

  for (const [index, arg] of args.entries()) {
    const spellings = [arg, `${arg} ${args[index + 1]}`];
    const command = commands.find(
      ({ name, formerName }) => spellings.includes(name) || arg === formerName,
    );
    if (!command) continue;
    const former = arg === command.formerName;
    const words = command.name.split(" ");
    return [
      ...words,
      // Options before the command: obniz-cli --token xxx os:list
      ...args.slice(0, index),
      ...args.slice(index + (former ? 1 : words.length)),
      // It did not ask in earlier versions, and scripts use it.
      ...(former && command.question ? ["--yes"] : []),
    ];
  }
  return args;
}
