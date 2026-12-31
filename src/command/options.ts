import fs from "node:fs";
import { z } from "zod";
import { DefaultParams } from "../defaults.js";
import { option } from "./define.js";

const text = () => z.string().optional();

/** Accepts "12345678" as well. What obniz Cloud cannot read as an ID, it takes for all devices. */
export const obnizId = () =>
  z
    .string()
    .regex(/^\d{4}-?\d{4}$/, "must look like 1234-5678")
    .transform((id) => id.replace(/^(\d{4})-?/, "$1-"));

export const existingFile = () =>
  z.string().refine((file) => fs.existsSync(file), {
    error: ({ input }) => `${input} does not exist`,
  });

/** The values of a repeatable option as one object. */
export const pairs = () =>
  z
    .array(z.string().regex(/^[^=]+=/, "must look like key=value"))
    .default([])
    .transform((list): Record<string, string> =>
      Object.fromEntries(
        list.map((pair) => {
          const [key] = pair.split("=", 1);
          return [key, pair.slice(key.length + 1)];
        }),
      ),
    );

const SERIAL = "Serial port:";
const OBNIZ_OS = "obnizOS:";
const DEVICE = "Device:";
const NETWORK = "Network settings:";
const CLOUD = "obniz Cloud:";

/** For a command that does one thing and ends. */
export const deviceArgument = {
  id: option(
    {
      flags: "<obnizID>",
      help: "the device, such as 1234-5678, or several with commas. - reads them from stdin",
      several: true,
    },
    obnizId(),
  ),
};

export const oneDeviceArgument = {
  id: option(
    { flags: "<obnizID>", help: "the device, such as 1234-5678" },
    obnizId(),
  ),
};

export const serialOptions = {
  port: option(
    {
      flags: "-p, --port <path>",
      help: "serial port of the device. AUTO finds one. Without it you choose from a list",
      group: SERIAL,
    },
    text(),
  ),
  baud: option(
    {
      flags: "-b, --baud <rate>",
      help: `speed for writing (default: ${DefaultParams.BAUD})`,
      group: SERIAL,
    },
    z.coerce
      .number({ error: "must be a number" })
      .int()
      .positive()
      .default(DefaultParams.BAUD),
  ),
};

export const hardwareOption = {
  hardware: option(
    {
      flags: "-h, --hardware <name>",
      help: `kind of hardware (default: ${DefaultParams.HARDWARE})`,
      group: OBNIZ_OS,
    },
    text(),
  ),
};

export const osOptions = {
  ...hardwareOption,
  version: option(
    {
      flags: "-v, --version <version>",
      help: "version of obnizOS (default: the latest)",
      group: OBNIZ_OS,
    },
    text(),
  ),
};

export const deviceOptions = {
  id: option(
    {
      flags: "-i, --id <obnizID>",
      help: "obnizID to write to the device. Its device key is taken from obniz Cloud",
      group: DEVICE,
    },
    obnizId().optional(),
  ),
  devicekey: option(
    {
      flags: "-d, --devicekey <key>",
      help: 'device key to write to the device. Quote it: "00000000&abcdefg"',
      group: DEVICE,
    },
    text(),
  ),
  obniz_id: option(
    {
      flags: "--obniz_id <obnizID>",
      help: "same as --id",
      group: DEVICE,
      hidden: true,
    },
    obnizId().optional(),
  ),
};

export const networkOptions = {
  config: option(
    {
      flags: "-c, --config <file>",
      help: "JSON file with the network settings, such as SSID and password",
      group: NETWORK,
    },
    text(),
  ),
  operation: option(
    {
      flags: "--operation <name>",
      help: "take the network settings from this operation",
      group: NETWORK,
    },
    text(),
  ),
  indication: option(
    {
      flags: "--indication <id>",
      help: "indication ID in the operation. next takes the next unfinished one",
      group: NETWORK,
    },
    text(),
  ),
};

export const tokenOption = {
  token: option(
    {
      flags: "--token <token>",
      help: "API key to use instead of the sign-in. Also read from OBNIZ_TOKEN",
      group: CLOUD,
    },
    text(),
  ),
};
