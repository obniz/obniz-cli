import type Obniz from "obniz";
import { z } from "zod";
import { wait } from "../../libs/wait.js";
import { defineCommand, option } from "../define.js";
import { deviceArgument, tokenOption } from "../options.js";
import { checkPins, GROUP, number, pin, useDevice } from "./use_device.js";

const uartOptions = {
  tx: option({ flags: "--tx <pin>", help: "pin that sends (required)" }, pin()),
  rx: option(
    { flags: "--rx <pin>", help: "pin that receives (required)" },
    pin(),
  ),
  baud: option(
    { flags: "--baud <rate>", help: "speed (default: 115200)" },
    number().int().min(1).max(5_000_000).default(115200),
  ),
  ...tokenOption,
};

function start(
  obniz: Obniz,
  { tx, rx, baud }: { tx: number; rx: number; baud: number },
) {
  checkPins(obniz, [tx, rx]);
  const uart = obniz.getFreeUart();
  uart.start({ tx, rx, baud });
  return uart;
}

export const UartReadCommand = defineCommand({
  name: "uart read",
  summary: "Show what arrives on a UART",
  group: GROUP,
  options: {
    ...deviceArgument,
    duration: option(
      {
        flags: "--duration <seconds>",
        help: "how long to listen (default: 10)",
      },
      number().positive().default(10),
    ),
    ...uartOptions,
  },
  async run({ duration, tx, rx, baud, ...args }) {
    const data = await useDevice(
      { ...args, seconds: duration },
      async (obniz) => {
        const uart = start(obniz, { tx, rx, baud });
        await wait(duration * 1000);
        return uart.readBytes();
      },
    );
    return { id: args.id, text: Buffer.from(data).toString(), data };
  },
  show({ text }) {
    if (text) console.log(text);
    else console.error("Nothing has arrived.");
  },
});

export const UartWriteCommand = defineCommand({
  name: "uart write",
  summary: "Send a text on a UART",
  group: GROUP,
  options: {
    ...deviceArgument,
    text: option({ flags: "<text>", help: "the text" }, z.string()),
    ...uartOptions,
  },
  async run({ text, tx, rx, baud, ...args }) {
    await useDevice(args, async (obniz) =>
      start(obniz, { tx, rx, baud }).send(text),
    );
    return { id: args.id, text };
  },
  show: ({ text }) => console.log(`Sent ${Buffer.byteLength(text)} bytes.`),
});
