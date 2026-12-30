import type Obniz from "obniz";
import { z } from "zod";
import { CliError } from "../../errors.js";
import { defineCommand, option } from "../define.js";
import { deviceArgument, tokenOption } from "../options.js";
import { GROUP, useDevice } from "./use_device.js";

function displayOf(obniz: Obniz) {
  if (obniz.display) return obniz.display;
  throw new CliError(`${obniz.id} (${obniz.hw}) has no display.`);
}

export const DisplayPrintCommand = defineCommand({
  name: "display print",
  summary: "Show a text on the display",
  group: GROUP,
  options: {
    ...deviceArgument,
    text: option(
      { flags: "<text>", help: "the text, in ASCII" },
      z.string().regex(/^[\n -~]*$/, "must be ASCII"),
    ),
    ...tokenOption,
  },
  async run({ text, ...args }) {
    await useDevice(args, async (obniz) => {
      const display = displayOf(obniz);
      display.clear();
      display.print(text);
    });
    return { id: args.id, text };
  },
  show: ({ id, text }) => console.log(`${id} shows: ${text}`),
});

export const DisplayClearCommand = defineCommand({
  name: "display clear",
  summary: "Clear the display",
  group: GROUP,
  options: { ...deviceArgument, ...tokenOption },
  async run(args) {
    await useDevice(args, async (obniz) => displayOf(obniz).clear());
    return { id: args.id };
  },
  show: ({ id }) => console.log(`The display of ${id} is empty.`),
});
