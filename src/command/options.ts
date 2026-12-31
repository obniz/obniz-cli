import { z } from "zod";
import { DefaultParams } from "../defaults.js";
import { option } from "./define.js";

const text = () => z.string().optional();

const SERIAL = "Serial port:";
const OBNIZ_OS = "obnizOS:";
const DEVICE = "Device:";
const NETWORK = "Network settings:";
const CLOUD = "obniz Cloud:";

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
    text(),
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
    text(),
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
