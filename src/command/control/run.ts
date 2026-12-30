import { Console } from "node:console";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type Obniz from "obniz";
import { z } from "zod";
import { CliError, ExitCode } from "../../errors.js";
import { getLogger } from "../../libs/logger/index.js";
import { control } from "../../libs/obnizio/control.js";
import { PrepareToken } from "../common/prepare_token.js";
import { defineCommand, jsonOption, option, printJson } from "../define.js";
import { deviceArgument, tokenOption } from "../options.js";
import { GROUP, number } from "./use_device.js";

/** What setTimeout() can wait for. */
const MAX_SECONDS = Math.floor((2 ** 31 - 1) / 1000);

export const RunCommand = defineCommand({
  name: "run",
  summary: "Run a JavaScript file that controls a device",
  description: `Runs a JavaScript file that controls a device with obniz.js. The file exports a function, which gets the connected device:

  export default async (obniz) => {
    obniz.io0.output(true);
    return await obniz.ad1.getWait();
  };

What the function returns is printed. When it has finished, the device is reset, which turns all outputs off.`,
  group: GROUP,
  options: {
    ...deviceArgument,
    file: option(
      { flags: "<file>", help: "JavaScript file that exports a function" },
      z.string(),
    ),
    timeout: option(
      {
        flags: "--timeout <seconds>",
        help: "stop after this time, with exit code 6 (default: 60)",
      },
      number().positive().max(MAX_SECONDS).default(60),
    ),
    ...jsonOption,
    ...tokenOption,
  },
  async run({ id, file, timeout, json, ...args }) {
    const token = PrepareToken(args);
    const stdout = console;
    // Then only what the function returns belongs there.
    if (json) globalThis.console = new Console(process.stderr);
    // Before connecting, so that a file with a mistake never touches the device.
    const work = await load(file);

    const result = await control(
      { token, id, timeout, keepState: false },
      async (obniz) => {
        getLogger().log(
          `Connected to ${id} (${obniz.hw}, obnizOS ${obniz.firmware_ver}).`,
        );
        return await work(obniz);
      },
    ).catch((error) => {
      if (error instanceof CliError) throw error;
      return crash(error);
    });

    globalThis.console = stdout;
    if (json) printJson(result ?? null);
    else if (result !== undefined) console.log(result);
  },
});

async function load(file: string): Promise<(obniz: Obniz) => unknown> {
  if (!fs.existsSync(file)) {
    throw new CliError(`${file} does not exist.`, ExitCode.Usage);
  }
  const module = await import(pathToFileURL(path.resolve(file)).href).catch(
    crash,
  );
  if (typeof module.default !== "function") {
    throw new CliError(
      `${file} must export a function: export default async (obniz) => { ... }`,
      ExitCode.Usage,
    );
  }
  return module.default;
}

/** Ends like any other script with an error: Node.js shows the line where it happened. */
const crash = (error: unknown) =>
  new Promise<never>(() => {
    void Promise.reject(error);
  });
