import { z } from "zod";
import { CliError, ExitCode } from "../../errors.js";
import { getLogger } from "../../libs/logger/index.js";
import Device, { type DeviceInfo } from "../../libs/obnizio/device.js";
import { PrepareToken } from "../common/prepare_token.js";
import { printTable } from "../common/table.js";
import { defineCommand, option } from "../define.js";
import { tokenOption } from "../options.js";
import { stateOf } from "./show_device.js";

const FILTER = "Which devices:";

export const DeviceListCommand = defineCommand({
  name: "device list",
  summary: "List your devices, the newest first",
  group: "Devices:",
  options: {
    online: option(
      {
        flags: "--online",
        help: "only the ones that are online",
        group: FILTER,
      },
      z.boolean().default(false),
    ),
    offline: option(
      {
        flags: "--offline",
        help: "only the ones that are not online",
        group: FILTER,
      },
      z.boolean().default(false),
    ),
    status: option(
      { flags: "--status <active|inactive>", help: "status", group: FILTER },
      z
        .enum(["active", "inactive"], { error: "must be active or inactive" })
        .optional(),
    ),
    hardware: option(
      { flags: "--hardware <name>", help: "kind of hardware", group: FILTER },
      z.string().optional(),
    ),
    serialCode: option(
      { flags: "--serial-code <code>", help: "serial code", group: FILTER },
      z.string().optional(),
    ),
    limit: option(
      {
        flags: "--limit <number>",
        help: "stop after so many devices (default: all of them)",
        group: FILTER,
      },
      z.coerce
        .number({ error: "must be a number" })
        .int()
        .positive()
        .optional(),
    ),
    ids: option(
      { flags: "--ids", help: "print only the obnizIDs" },
      z.boolean().default(false),
    ),
    ...tokenOption,
  },
  async run({ token, online, offline, limit, ids, ...conditions }) {
    if (online && offline) {
      throw new CliError(
        "Give either --online or --offline, not both.",
        ExitCode.Usage,
      );
    }
    const { hardware, status, serialCode } = conditions;
    // obniz Cloud uses only the first of these conditions, so check all of them here as well.
    const matches = (device: DeviceInfo) =>
      (!hardware || device.hardware === hardware) &&
      (!status || device.status === status) &&
      (!serialCode || device.serialCode === serialCode) &&
      (!online || device.deviceLiveInfo?.isOnline) &&
      (!offline || !device.deviceLiveInfo?.isOnline);

    const devices: DeviceInfo[] = [];
    const all = Device.list(PrepareToken({ token }), {
      hw: hardware,
      status,
      serialCode,
    });
    for await (const device of all) {
      if (matches(device)) devices.push(device);
      if (devices.length === limit) break;
    }
    return ids ? devices.map(({ id }) => id) : devices;
  },
  show(found) {
    if (!found.length) return getLogger().log("No devices.");
    const devices = found.filter((device) => typeof device !== "string");
    if (!devices.length) return console.log(found.join("\n"));
    printTable([
      ["ID", "STATE", "HARDWARE", "OBNIZOS", "DESCRIPTION"],
      ...devices.map((device) => [
        device.id,
        stateOf(device),
        device.hardware,
        device.osVersion,
        device.description,
      ]),
    ]);
  },
});
