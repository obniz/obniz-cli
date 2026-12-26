import { getLogger } from "../../libs/logger/index.js";
import { erase } from "../../libs/os/erase.js";
import { PreparePort } from "../common/prepare_port.js";
import { type CommandArgs, defineCommand } from "../define.js";
import { serialOptions } from "../options.js";

export const EraseCommand = defineCommand({
  name: "os:erase",
  summary: "Erase everything on a device",
  group: "obnizOS:",
  options: serialOptions,
  async run(args) {
    const port = await PreparePort(args);
    getLogger().log("Erasing...");
    await erase(port);
  },
});

export type EraseCommandArgs = CommandArgs<typeof EraseCommand>;
