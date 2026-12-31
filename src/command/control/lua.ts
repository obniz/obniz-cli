import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { text } from "node:stream/consumers";
import { chalkStderr } from "chalk";
import type Obniz from "obniz";
import { z } from "zod";
import { CliError, ExitCode } from "../../errors.js";
import { getLogger } from "../../libs/logger/index.js";
import { control } from "../../libs/obnizio/control.js";
import {
  evaluate,
  LUA_FILE,
  startLua,
  stopLua,
} from "../../libs/obnizio/lua.js";
import { readFile, saveFile } from "../../libs/obnizio/device_files.js";
import { PrepareToken } from "../common/prepare_token.js";
import { defineCommand, option } from "../define.js";
import { deviceArgument, tokenOption } from "../options.js";
import {
  GROUP,
  MAX_SECONDS,
  number,
  TIMEOUT,
  useDevice,
} from "./use_device.js";

export const LuaWriteCommand = defineCommand({
  name: "lua write",
  summary: "Save a Lua file on a device and start it",
  description: `Saves a Lua file on a device and starts it. It takes the place of the Lua that is saved there. From then on it runs whenever the device is on, also without a network.`,
  group: GROUP,
  options: {
    ...deviceArgument,
    file: option({ flags: "<file>", help: "the Lua file" }, z.string()),
    ...tokenOption,
  },
  async run({ file, ...args }) {
    if (!fs.existsSync(file)) {
      throw new CliError(`${file} does not exist.`, ExitCode.Usage);
    }
    const code = fs.readFileSync(file);
    await useDevice({ ...args, seconds: 60 }, async (obniz, fail) => {
      await stopLua(obniz);
      await saveFile(obniz, LUA_FILE, code);
      // Before version 8, obnizOS does not report every failure.
      if (!code.equals(await readFile(obniz, LUA_FILE))) {
        throw new CliError(
          `${obniz.id} has not saved ${file} completely. Its storage may be full.`,
        );
      }
      await startLua(obniz, path.basename(file), fail);
    });
    return { id: args.id, file, size: code.length };
  },
  show: ({ id, file }) => console.log(`${file} is saved on ${id} and runs.`),
});

export const LuaReplCommand = defineCommand({
  name: "lua repl",
  summary: "Run Lua on a device, line by line",
  description: `Runs Lua on a device, line by line, and shows the results. Ctrl+D ends it. Without a terminal, it runs what it gets on stdin:

  echo 'return os.getVersion()' | obniz lua repl 1234-5678

The code has the same global variables as the Lua that is saved on the device. It is not saved: what you define or change is gone when the device restarts.`,
  group: GROUP,
  options: {
    ...deviceArgument,
    timeout: option(
      {
        flags: "--timeout <seconds>",
        help: "how long to wait for a result (default: 30)",
      },
      number().positive().max(MAX_SECONDS).default(30),
    ),
    ...tokenOption,
  },
  async run({ id, timeout: seconds, ...args }) {
    const token = PrepareToken(args);
    const isInteractive = process.stdin.isTTY;
    const code = isInteractive ? "" : await text(process.stdin);
    if (!isInteractive && !code.trim()) {
      throw new CliError(
        `There is no Lua on stdin. For example: echo 'return os.getVersion()' | obniz lua repl ${id}`,
        ExitCode.Usage,
      );
    }
    const timeout = isInteractive ? MAX_SECONDS : TIMEOUT + seconds;
    await control(
      { token, id, timeout, keepState: true },
      async (obniz, fail) => {
        if (isInteractive) await talk(obniz, seconds, fail);
        else await runOnce(obniz, code, seconds);
      },
    );
  },
});

async function runOnce(obniz: Obniz, code: string, seconds: number) {
  listen(obniz, (show) => show());
  const { printed, result, error } = await evaluate(obniz, code, seconds);
  if (printed) console.log(printed);
  if (error) throw new CliError(error);
  if (result) console.log(result);
}

async function talk(
  obniz: Obniz,
  seconds: number,
  fail: (error: Error) => void,
) {
  getLogger().log(
    `Connected to ${obniz.id} (${obniz.hw}, obnizOS ${obniz.firmware_ver}). Ctrl+D ends it.`,
  );
  // stdout is for the results.
  const input = readline.createInterface({
    input: process.stdin,
    output: process.stderr,
  });
  input.on("SIGINT", () => fail(new CliError("Canceled.", ExitCode.Canceled)));

  let isWaiting = false;
  let code = "";
  const ask = () => {
    isWaiting = true;
    input.setPrompt(code ? ">> " : "> ");
    input.prompt();
  };
  // Above the line in which the user is typing.
  listen(obniz, (show) => {
    if (isWaiting) {
      readline.cursorTo(process.stderr, 0);
      readline.clearLine(process.stderr, 0);
    }
    show();
    if (isWaiting) input.prompt(true);
  });

  ask();
  for await (const line of input) {
    isWaiting = false;
    code += code ? `\n${line}` : line;
    if (code.trim()) {
      try {
        const answer = await evaluate(obniz, code, seconds);
        if (answer.printed) console.log(answer.printed);
        if (answer.result) console.log(answer.result);
        if (answer.error && !answer.isIncomplete) showError(answer.error);
        if (!answer.isIncomplete) code = "";
      } catch (error) {
        showError((error as Error).message);
        code = "";
      }
    }
    ask();
  }
  // The shell goes on in a new line.
  console.error();
}

const showError = (message: string) =>
  console.error(chalkStderr.red(`error: ${message}`));

/** Shows what the Lua on the device sends by itself: with cloud.pluginSend(), and its errors. */
function listen(obniz: Obniz, around: (show: () => void) => void) {
  // A function that is called again and again would report the same error each time.
  let last = "";
  const report = ({ message }: { message: string }) => {
    if (message === last) return;
    last = message;
    around(() => showError(message));
  };
  obniz.onerror = (_, error) => report(error);
  if (!obniz.plugin) return;
  obniz.plugin.onError = report;
  obniz.plugin.onreceive = (data, string) =>
    around(() => console.log(string ?? Buffer.from(data).toString("hex")));
}
