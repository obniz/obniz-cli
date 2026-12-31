import { flash } from "../../libs/os/flash.js";
import { configure, prepareConfiguration } from "../common/configuration.js";
import { PrepareOs } from "../common/prepare_os.js";
import { PreparePort } from "../common/prepare_port.js";
import { type CommandArgs, defineCommand } from "../define.js";
import {
  deviceOptions,
  networkOptions,
  osOptions,
  serialOptions,
  tokenOption,
} from "../options.js";

export const FlashCommand = defineCommand({
  name: "os:flash",
  summary: "Write obnizOS to a device, and configure it",
  group: "obnizOS:",
  options: {
    ...serialOptions,
    ...osOptions,
    ...deviceOptions,
    ...networkOptions,
    ...tokenOption,
  },
  async run(args) {
    const configuration = await prepareConfiguration(args);
    const port = await PreparePort(args);
    const os = await PrepareOs(args);

    await flash(port, os, undefined, { token: args.token });

    if (configuration) {
      await configure(port, configuration);
    } else {
      console.log(`No configuration found. Finished.`);
    }
  },
});

export type FlashCommandArgs = CommandArgs<typeof FlashCommand>;
