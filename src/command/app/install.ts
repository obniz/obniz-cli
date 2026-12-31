import { z } from "zod";
import Device from "../../libs/obnizio/device.js";
import { PrepareToken } from "../common/prepare_token.js";
import { defineCommand, option } from "../define.js";
import { showDevice } from "../device/show_device.js";
import { deviceArgument, pairs, tokenOption } from "../options.js";
import { checkSettings } from "./settings.js";

export const AppInstallCommand = defineCommand({
  name: "app install",
  summary: "Install an app on a device",
  group: "Apps:",
  options: {
    ...deviceArgument,
    app: option(
      {
        flags: "<appID>",
        help: "the app, such as wa_MTIz. The page of the app on obniz Cloud shows it",
      },
      z.string(),
    ),
    set: option(
      {
        flags: "--set <key=value>",
        help: "a setting of the app. Can be given several times",
        repeatable: true,
      },
      pairs(),
    ),
    ...tokenOption,
  },
  async run({ id, app, set, ...args }) {
    const device = await Device.installApp(PrepareToken(args), id, app, set);
    checkSettings(set, device);
    return device;
  },
  show: showDevice,
});
