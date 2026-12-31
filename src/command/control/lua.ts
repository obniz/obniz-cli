import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { text } from "node:stream/consumers";
import { chalkStderr } from "chalk";
import type Obniz from "obniz";
import { CliError, ExitCode } from "../../errors.js";
import { getLogger } from "../../libs/logger/index.js";
import { control } from "../../libs/obnizio/control.js";
import {
  evaluate,
  listen,
  LUA_FILE,
  runLua,
  startLua,
  stopLua,
} from "../../libs/obnizio/lua.js";
import { readFile, saveFile } from "../../libs/obnizio/device_files.js";
import { PrepareToken } from "../common/prepare_token.js";
import { defineCommand, option } from "../define.js";
import {
  deviceArgument,
  existingFile,
  oneDeviceArgument,
  tokenOption,
} from "../options.js";
import {
  GROUP,
  MAX_SECONDS,
  number,
  TIMEOUT,
  useDevice,
} from "./use_device.js";

/** The time to connect comes on top of it. */
const LONGEST = MAX_SECONDS - TIMEOUT;

const luaFile = {
  file: option({ flags: "<file>", help: "the Lua file" }, existingFile()),
};

export const LuaRunCommand = defineCommand({
  name: "lua run",
  summary: "Run a Lua file on a device without saving it",
  description: `Runs a Lua file on a device without saving it, and shows what it prints until you press Ctrl+C. An error in the Lua also ends it.

The Lua that is saved on the device stops meanwhile. Only its global variables are still there. In the end the device is reset, which turns all outputs off, and the saved Lua starts again.`,
  group: GROUP,
  options: {
    ...oneDeviceArgument,
    ...luaFile,
    duration: option(
      {
        flags: "--duration <seconds>",
        help: "how long to run it (default: until Ctrl+C)",
      },
      number().positive().max(LONGEST).default(LONGEST),
    ),
    ...tokenOption,
  },
  async run({ file, duration, ...args }) {
    const code = fs.readFileSync(file, "utf8");
    let isRunning = false;
    await useDevice({ ...args, seconds: duration }, async (obniz) => {
      const end = Promise.withResolvers<void>();
      // It can also come before somebody waits for it.
      end.promise.catch(() => {});
      setTimeout(end.resolve, duration * 1000);
      // Nobody reads the output any more, as in "obniz lua run 1234-5678 main.lua | head -1".
      process.stdout.once("error", () => end.resolve());
      // The saved Lua has to start again in any case.
      for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
        process.once(signal, () =>
          end.reject(new CliError("Canceled.", ExitCode.Canceled)),
        );
      }
      isRunning = true;
      getLogger().log(
        `${file} runs on ${obniz.id} (${obniz.hw}, obnizOS ${obniz.firmware_ver}). Ctrl+C ends it.`,
      );
      await runLua(obniz, path.basename(file), code, {
        show: (text) => console.log(text),
        end: end.promise,
      });
    }).catch((error) => {
      if (!isRunning || error.exitCode !== ExitCode.Offline) throw error;
      throw new CliError(
        `${error.message} ${file} may go on there. To end it: obniz device reboot ${args.id}`,
        error.exitCode,
      );
    });
  },
});

export const LuaWriteCommand = defineCommand({
  name: "lua write",
  summary: "Save a Lua file on a device and start it",
  description: `Saves a Lua file on a device and starts it. It takes the place of the Lua that is saved there. From then on it runs whenever the device is on, also without a network.`,
  group: GROUP,
  options: {
    ...deviceArgument,
    ...luaFile,
    ...tokenOption,
  },
  async run({ file, ...args }) {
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
    ...oneDeviceArgument,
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
  showMessages(obniz, (show) => show());
  const { printed, result, error } = await evaluate(obniz, code, seconds);
  process.stdout.write(printed);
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
  showMessages(obniz, (show) => {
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
        process.stdout.write(answer.printed);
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
function showMessages(obniz: Obniz, around: (show: () => void) => void) {
  let last = "";
  listen(obniz, {
    onData: (text) => around(() => console.log(text)),
    onError(message) {
      // A function that is called again and again would report the same error each time.
      if (message === last) return;
      last = message;
      around(() => showError(message));
    },
  });
}
