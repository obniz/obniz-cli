import Device from "../../libs/obnizio/device.js";
import { PrepareToken } from "../common/prepare_token.js";
import { defineCommand } from "../define.js";
import { deviceArgument, tokenOption } from "../options.js";
import { showDevice } from "./show_device.js";

export const DeviceGetCommand = defineCommand({
  name: "device get",
  summary: "Show a device: connection, settings, metadata",
  group: "Devices:",
  options: { ...deviceArgument, ...tokenOption },
  run: ({ id, ...args }) => Device.info(PrepareToken(args), id),
  show: showDevice,
});
