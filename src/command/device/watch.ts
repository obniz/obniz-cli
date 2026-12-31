import { z } from "zod";
import { CliError, ExitCode } from "../../errors.js";
import { getLogger } from "../../libs/logger/index.js";
import Device from "../../libs/obnizio/device.js";
import { wait } from "../../libs/wait.js";
import { PrepareToken } from "../common/prepare_token.js";
import { defineCommand, jsonOption, option } from "../define.js";
import { oneDeviceArgument, tokenOption } from "../options.js";
import { formatTime } from "./show_device.js";

const seconds = z.coerce.number({ error: "must be a number" });

export const DeviceWatchCommand = defineCommand({
  name: "device watch",
  summary: "Show when a device goes online or offline, until Ctrl+C",
  description:
    "Shows the connection of a device now and each time it changes, and how far an update of obnizOS is. With --json, each change is one line of JSON.",
  group: "Devices:",
  options: {
    ...oneDeviceArgument,
    until: option(
      {
        flags: "--until <online|offline>",
        help: "stop as soon as the device is online or offline",
      },
      z
        .enum(["online", "offline"], { error: "must be online or offline" })
        .optional(),
    ),
    timeout: option(
      {
        flags: "--timeout <seconds>",
        help: "stop after this time. If --until is still waiting, the exit code is 6",
      },
      seconds.positive().optional(),
    ),
    interval: option(
      {
        flags: "--interval <seconds>",
        help: "how often to ask obniz Cloud (default: 5)",
      },
      seconds.min(1).default(5),
    ),
    ...jsonOption,
    ...tokenOption,
  },
  async run({ id, until, timeout, interval, json, ...args }) {
    const token = PrepareToken(args);
    const end = timeout ? Date.now() + timeout * 1000 : Infinity;
    // Nobody reads the output any more, as in "obniz device watch 1234-5678 | head -1".
    let unread = false;
    process.stdout.once("error", () => (unread = true));

    let shown: string | undefined;
    while (!unread) {
      try {
        const state = await Device.connection(token, id);
        if (JSON.stringify(state) !== shown) {
          shown = JSON.stringify(state);
          const now = new Date().toISOString();
          console.log(
            json
              ? JSON.stringify({ time: now, id, ...state })
              : line(now, state),
          );
        }
        if (until && state.isOnline === (until === "online")) return;
      } catch (error) {
        // Once it has worked, obniz Cloud will most likely be back soon.
        const temporary =
          shown &&
          error instanceof CliError &&
          error.exitCode === ExitCode.Failure;
        if (!temporary) throw error;
        getLogger().error(error.message);
      }
      if (Date.now() >= end) {
        if (!until) return;
        throw new CliError(
          `${id} did not go ${until} within ${timeout} seconds.`,
          ExitCode.Timeout,
        );
      }
      await wait(Math.min(interval * 1000, end - Date.now()));
    }
  },
});

function line(
  now: string,
  state: Awaited<ReturnType<typeof Device.connection>>,
): string {
  const { isOnline, onlineAt, offlineAt, otaProgress, osVersion } = state;
  const since = isOnline ? onlineAt : offlineAt;
  return [
    formatTime(now),
    `${isOnline ? "online" : "offline"}${since ? ` since ${formatTime(since)}` : ""}`,
    `obnizOS ${osVersion}`,
    ...(otaProgress === null ? [] : [`updating ${otaProgress} %`]),
  ].join("  ");
}
