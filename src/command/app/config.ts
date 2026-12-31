import { z } from "zod";
import { CliError, ExitCode } from "../../errors.js";
import Device from "../../libs/obnizio/device.js";
import { PrepareToken } from "../common/prepare_token.js";
import { defineCommand, option } from "../define.js";
import { showDevice } from "../device/show_device.js";
import { deviceArgument, pairs, tokenOption } from "../options.js";
import { checkSettings } from "./settings.js";

export const AppConfigCommand = defineCommand({
  name: "app config",
  summary: "Change the settings of the app on a device",
  description:
    "Changes the settings of the app on a device. Everything that is not given stays as it is. 'obniz device get' shows the settings.",
  group: "Apps:",
  options: {
    ...deviceArgument,
    set: option(
      {
        flags: "--set <key=value>",
        help: "change a setting. Can be given several times",
        repeatable: true,
      },
      pairs(),
    ),
    unset: option(
      {
        flags: "--unset <key>",
        help: "remove a setting. Can be given several times",
        repeatable: true,
      },
      z.array(z.string()).default([]),
    ),
    ...tokenOption,
  },
  async run({ id, set, unset, ...args }) {
    if (!Object.keys(set).length && !unset.length) {
      throw new CliError(
        `Nothing to change. Give --set or --unset. To see the settings: obniz device get ${id}`,
        ExitCode.Usage,
      );
    }
    const token = PrepareToken(args);
    // obniz Cloud replaces all settings with the ones it gets.
    const settings = { ...(await Device.info(token, id)).configs, ...set };
    for (const key of unset) delete settings[key];
    const device = await Device.configureApp(token, id, settings);
    checkSettings(settings, device);
    return device;
  },
  show: showDevice,
});
