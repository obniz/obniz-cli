import { z } from "zod";
import { CliError, ExitCode } from "../../errors.js";
import { getLogger } from "../../libs/logger/index.js";
import { readConfigFile } from "../common/read_config_file.js";
import { defineCommand, option } from "../define.js";
import { networkOptions } from "../options.js";

export const ConfigViaWifiCommand = defineCommand({
  name: "os config-via-wifi",
  formerName: "os:config-via-wifi",
  summary: "Send network settings to new devices nearby over Wi-Fi",
  description:
    "Finds devices in setting mode with the Wi-Fi of this machine and sends the network settings to one after another, until Ctrl+C.",
  group: "obnizOS:",
  options: {
    config: networkOptions.config,
    duplicate: option(
      {
        flags: "--duplicate <true|false>",
        help: "send again to a device that already got the settings (default: true)",
        group: "Network settings:",
      },
      z
        .union([z.boolean(), z.stringbool()], {
          error: "must be true or false",
        })
        .default(true),
    ),
  },
  async run({ config, duplicate }, signal) {
    if (!config) {
      throw new CliError(
        "Give the file with the network settings with --config.",
        ExitCode.Usage,
      );
    }
    const configs = readConfigFile(config);
    const { default: WiFi } = await import("../../libs/os/wifi/index.js");

    // A program that uses this package can stop it with the signal, and gets control back at once.
    // No further device gets the settings after that.
    const aborted = new Promise<void>((resolve) => {
      const stop = () => {
        getLogger().log("Aborted.");
        resolve();
      };
      if (signal?.aborted) stop();
      signal?.addEventListener("abort", stop, { once: true });
    });
    await Promise.race([
      aborted,
      new WiFi().setNetwork(configs, duplicate, signal),
    ]);
  },
});
