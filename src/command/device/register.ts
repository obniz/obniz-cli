import { z } from "zod";
import { CliError, ExitCode } from "../../errors.js";
import Device from "../../libs/obnizio/device.js";
import { getClientSdk } from "../../libs/obnizio/sdk.js";
import { PrepareToken } from "../common/prepare_token.js";
import { canAsk, input } from "../common/prompt.js";
import { defineCommand, option } from "../define.js";
import { tokenOption } from "../options.js";
import { showDevice } from "./show_device.js";

export const DeviceRegisterCommand = defineCommand({
  name: "device register",
  summary: "Make a device yours with the QR code on it",
  description:
    "Makes a device yours with the QR code on it. If the device is online, it restarts.",
  group: "Devices:",
  options: {
    url: option(
      {
        flags: "[url]",
        help: "content of the QR code, https://obniz.com/sn/... Without it you are asked",
      },
      z.string().optional(),
    ),
    ...tokenOption,
  },
  async run({ url, ...args }) {
    const token = PrepareToken(args);
    if (!url && !canAsk()) {
      throw new CliError(
        "Give the content of the QR code: obniz device register https://obniz.com/sn/...",
        ExitCode.Usage,
      );
    }
    url ||= await input("Scan the QR code of the device:");
    const { registerDevice } = getClientSdk(token);
    const { registrateDevice: device } = await registerDevice({
      url: url.trim(),
    });
    if (!device) throw new CliError("obniz Cloud returned no device.");
    return await Device.info(token, device.id);
  },
  show: showDevice,
});
